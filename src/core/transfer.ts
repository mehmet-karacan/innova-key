import { b64decStrict, b64enc, randomBytes } from '../vault/bytes';
import { LIMITS, SIZES } from '../vault/constants';
import { createVaultWithKek, openVaultWithKek, openWithDek, rekeyVaultWithKek } from '../vault/crypto';
import { type DeviceCtx, openDeviceState, sealDeviceState } from '../vault/deviceState';
import { VaultError } from '../vault/errors';
import { parseEnvelope } from '../vault/format';
import type { DeviceStateOp, VaultRepository } from '../vault/repository';
import type { OpenSession } from './session';

/**
 * §W08: tasima, yedek, kurtarma, rekey ve sifirlama. Ana parola core'a hic gelmez: UI worker'i KEK uretir.
 * Her cok adimli akis tek kullanimlik, sureli ve bellekte tutulan bir kayitla yurur (kilit/yeni baslangicta silinir).
 * Hicbir basarisizlik mevcut kasayi silmez: kasa degisimleri tek IDB transaction'dir (CAS + atomik).
 */

export const TRANSFER_TTL_MS = 180_000;
export const RESET_PHRASE = 'SIL';

export type TransferCode =
  | 'INVALID_VAULT' | 'UNSUPPORTED_FORMAT' | 'TOO_LARGE' | 'AUTH_FAILED' | 'VAULT_CORRUPT' | 'STALE' | 'CONFLICT' | 'CONFIRM_REQUIRED'
  | 'POLICY_BLOCKED' | 'LOCKED' | 'WRITE_FAILED' | 'QUOTA' | 'LIMIT' | 'NOT_AVAILABLE' | 'INVALID_INPUT' | 'KDF_FAILED' | 'CANCELLED';
export type Fail = { ok: false; code: TransferCode };

type Pending =
  | { kind: 'export'; id: string; expires: number; salt: Uint8Array; epochId: string; vaultId: string }
  | {
      kind: 'import'; id: string; expires: number; intent: 'verify' | 'replace'; file: Uint8Array; fileSalt: Uint8Array;
      newSalt: Uint8Array; state: 'EMPTY' | 'OK' | 'RECOVERY_AVAILABLE' | 'BOTH_INVALID' | 'UNSUPPORTED'; epochId: string | null;
    }
  | { kind: 'rekey'; id: string; expires: number; salt: Uint8Array; epochId: string; vaultId: string; keyEpoch: number }
  | { kind: 'recover'; id: string; expires: number; salt: Uint8Array }
  | { kind: 'reset'; id: string; expires: number };

export interface TransferDeps {
  repo: VaultRepository;
  now(): number;
  rng?(n: number): Uint8Array;
  randomId?(): string;
  /** Politika: sifreli export izni (core'da uygulanir). */
  exportAllowed(): Promise<boolean>;
}

const mapVault = (e: unknown): TransferCode => {
  if (e instanceof VaultError) {
    switch (e.code) {
      case 'AUTH_FAILED': case 'VAULT_CORRUPT': case 'INVALID_VAULT': case 'UNSUPPORTED_FORMAT': case 'TOO_LARGE': case 'CONFLICT': case 'QUOTA':
      case 'LIMIT': case 'INVALID_INPUT': case 'KDF_FAILED':
        return e.code;
      case 'UNSUPPORTED_SCHEMA': return 'UNSUPPORTED_FORMAT';
      default: return 'WRITE_FAILED';
    }
  }
  return 'WRITE_FAILED';
};

export class TransferService {
  private pending: Pending | null = null;
  /** Iptal nesli: clear() her cagrida artar. Takas edilmis (calismaya baslamis) islemler her asenkron
   *  sinirda kendi nesillerini karsilar; degistiyseler commit/sir teslimi yapmadan CANCELLED doner (F02). */
  private cancelGen = 0;

  constructor(private readonly d: TransferDeps) {}

  private rng = (n: number): Uint8Array => (this.d.rng ?? randomBytes)(n);
  private id = (): string => (this.d.randomId ? this.d.randomId() : Array.from(this.rng(16), (b) => b.toString(16).padStart(2, '0')).join(''));

  /** Kilit, baslangic, yeni kasa: bekleyen ve CALISMAKTA OLAN tum akislar gecersiz (A122, F02).
   *  Commit edilmis bir is geri alinamaz; bu sadece HENUZ commit olmamislari durdurur. */
  clear(): void {
    this.pending = null;
    this.cancelGen++;
  }

  private cancelled(gen: number): boolean {
    return gen !== this.cancelGen;
  }

  private take<K extends Pending['kind']>(kind: K, id: string): Extract<Pending, { kind: K }> | null {
    const p = this.pending;
    if (!p || p.kind !== kind || p.id !== id) return null;
    if (this.d.now() > p.expires) {
      this.pending = null;
      return null;
    }
    return p as Extract<Pending, { kind: K }>;
  }

  private timer: ReturnType<typeof setTimeout> | null = null;

  private set(p: Pending): void {
    this.pending = p; // tek bekleyen akis: yeni baslangic oncekini gecersiz kilar
    // TTL dolunca (gercek zamanlayici) bekleyen kayit - yuklenmis yedek dosyasi dahil - bellekten dusurulur
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => { if (this.pending === p) this.pending = null; }, p.expires - this.d.now() + 1000);
    (this.timer as { unref?: () => void }).unref?.();
  }

  // ---------------------------------------------------------------- export (A121, A122, A124)

  async exportBegin(s: OpenSession): Promise<{ ok: true; exportId: string; salt: string } | Fail> {
    if (!(await this.d.exportAllowed())) return { ok: false, code: 'POLICY_BLOCKED' };
    const salt = this.rng(SIZES.salt);
    const id = this.id();
    this.set({ kind: 'export', id, expires: this.d.now() + TRANSFER_TTL_MS, salt, epochId: s.epochId, vaultId: s.vaultId });
    return { ok: true, exportId: id, salt: b64enc(salt) };
  }

  /**
   * Dosya, mevcut kasanin ayri bir sifreli kopyasidir: yeni vaultId, yeni salt, yeni DEK; dosya ana parolasi ile acilir.
   * Cihaz guveni, tarayici izinleri ve oturum dosyaya GIRMEZ (yalniz kasa icerigi).
   */
  async exportComplete(
    s: OpenSession, id: string, kekB64: string, readPayload: () => Promise<unknown>, guard: () => boolean | Promise<boolean>,
  ): Promise<{ ok: true; bytes: string; entries: number } | Fail> {
    const p = this.take('export', id);
    if (!p || p.epochId !== s.epochId || p.vaultId !== s.vaultId) return { ok: false, code: 'STALE' };
    this.pending = null;
    const gen = this.cancelGen;
    if (!(await this.d.exportAllowed())) return { ok: false, code: 'POLICY_BLOCKED' }; // yetki tamamlanma aninda yeniden
    let kek: Uint8Array | null = null;
    try {
      kek = b64decStrict(kekB64);
      const payload = await readPayload();
      if (!(await guard())) return { ok: false, code: 'LOCKED' };
      if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' };
      const { bytes, dek } = await createVaultWithKek({ kek, salt: p.salt, payload, rng: this.rng, vaultId: crypto.randomUUID() });
      dek.fill(0);
      if (!(await guard())) return { ok: false, code: 'LOCKED' };
      if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' }; // dosya (sifreli) sir: iptal sonrasinda donmez
      const entries = (payload as { entries: unknown[] }).entries.length;
      return { ok: true, bytes: b64enc(bytes), entries };
    } catch (e) {
      return { ok: false, code: mapVault(e) };
    } finally {
      kek?.fill(0);
    }
  }

  // ---------------------------------------------------------------- import / dogrulama (A123, A125-A128)

  /**
   * intent 'verify': dosya yalniz acilabilir mi diye denenir; hicbir sey yazilmaz (yedek dogrulama = geri acilis kaniti).
   * intent 'replace': mevcut kasa yerine gecer. Kasa saglamsa acik oturum + taze dogrulama ister (cagiran saglar).
   */
  async importBegin(
    fileB64: string, intent: 'verify' | 'replace', s: OpenSession | null,
  ): Promise<{ ok: true; importId: string; fileSalt: string; newSalt?: string; replacesExisting: boolean } | Fail> {
    let file: Uint8Array;
    try {
      if (typeof fileB64 !== 'string' || fileB64.length > Math.ceil((LIMITS.fileBytes * 4) / 3) + 8) return { ok: false, code: 'TOO_LARGE' };
      file = b64decStrict(fileB64);
    } catch {
      return { ok: false, code: 'INVALID_VAULT' };
    }
    let parsed;
    try {
      parsed = parseEnvelope(file); // KDF'den ve herhangi bir yazimdan once sabit profil/canonical denetimi
    } catch (e) {
      return { ok: false, code: mapVault(e) };
    }
    const state = (await this.d.repo.inspect()).state;
    if (intent === 'replace' && state === 'OK' && !s) return { ok: false, code: 'LOCKED' };
    const newSalt = intent === 'replace' ? this.rng(SIZES.salt) : new Uint8Array(SIZES.salt);
    const id = this.id();
    this.set({
      kind: 'import', id, expires: this.d.now() + TRANSFER_TTL_MS, intent, file, fileSalt: parsed.salt, newSalt, state,
      epochId: intent === 'replace' && state === 'OK' && s ? s.epochId : null,
    });
    return {
      ok: true, importId: id, fileSalt: b64enc(parsed.salt), ...(intent === 'replace' ? { newSalt: b64enc(newSalt) } : {}),
      replacesExisting: intent === 'replace' && state !== 'EMPTY',
    };
  }

  /** Dis dosyayla dolu mu: replace'te mevcut kasa varsa acik onay (confirmReplace) zorunlu. Onay yoksa akis tuketilmez. */
  async importComplete(
    p: { importId: string; kekFile: string; kekNew?: string; confirmReplace?: boolean },
    s: OpenSession | null,
    opId: string,
  ): Promise<{ ok: true; entries: number; replaced: boolean } | Fail> {
    const pend = this.take('import', p.importId);
    if (!pend) return { ok: false, code: 'STALE' };
    if (pend.intent === 'replace' && pend.state !== 'EMPTY' && p.confirmReplace !== true) return { ok: false, code: 'CONFIRM_REQUIRED' };
    if (pend.epochId !== null && (!s || s.epochId !== pend.epochId)) {
      this.pending = null;
      return { ok: false, code: 'STALE' };
    }
    this.pending = null; // tek kullanim
    const gen = this.cancelGen;
    let kekFile: Uint8Array | null = null;
    let kekNew: Uint8Array | null = null;
    try {
      kekFile = b64decStrict(p.kekFile);
      const u = await openVaultWithKek(pend.file, kekFile); // yanlis ana parola/bozuk tag/sema ihlali: yazim yok
      try {
        if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' }; // KDF beklesinde clear/lock
        if (pend.intent === 'verify') return { ok: true, entries: u.payload.entries.length, replaced: false };
        if (typeof p.kekNew !== 'string') return { ok: false, code: 'INVALID_INPUT' };
        kekNew = b64decStrict(p.kekNew);
        const now = await this.d.repo.inspect();
        const meta = await this.d.repo.currentMeta();
        if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' }; // yazim karari oncesi son kontrol
        if (now.state !== pend.state) return { ok: false, code: 'CONFLICT' }; // begin ile complete arasinda durum degisti
        // Yeni kasa: yeni vaultId + yeni salt + yeni DEK (dosyanin DEK'i yerel kasaya tasinmaz)
        const made = await createVaultWithKek({ kek: kekNew, salt: pend.newSalt, payload: u.payload, rng: this.rng, vaultId: crypto.randomUUID() });
        made.dek.fill(0);
        if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' }; // commit oncesi mutlak son kontrol
        await this.d.repo.commit({
          expectedRevision: meta?.revision ?? null, newBytes: made.bytes, opId, allowReplace: true,
          quarantineCurrent: pend.state === 'RECOVERY_AVAILABLE' || pend.state === 'BOTH_INVALID' || pend.state === 'UNSUPPORTED',
          deviceState: { kind: 'clear' }, // device trust/tercihler yeni kasada yeniden kurulur (A124)
        });
        return { ok: true, entries: u.payload.entries.length, replaced: pend.state !== 'EMPTY' };
      } finally {
        u.dek.fill(0);
      }
    } catch (e) {
      return { ok: false, code: mapVault(e) };
    } finally {
      kekFile?.fill(0);
      kekNew?.fill(0);
    }
  }

  /** Bekleyen import mevcut saglam kasanin yerine geciyorsa tamamlanma aninda da taze oturum gerekir. */
  importNeedsSession(id: string): boolean {
    const p = this.pending;
    return !!p && p.kind === 'import' && p.id === id && p.epochId !== null;
  }

  // ---------------------------------------------------------------- rekey (A129-A131)

  async rekeyBegin(s: OpenSession): Promise<{ ok: true; rekeyId: string; salt: string }> {
    const salt = this.rng(SIZES.salt);
    const id = this.id();
    this.set({ kind: 'rekey', id, expires: this.d.now() + TRANSFER_TTL_MS, salt, epochId: s.epochId, vaultId: s.vaultId, keyEpoch: s.keyEpoch });
    return { ok: true, rekeyId: id, salt: b64enc(salt) };
  }

  /**
   * Yeni salt + yeni DEK + yeni IV'ler; cihaz durumu yeni DEK ile ayni transaction'da yeniden sifrelenir; onceki anlik goruntu
   * (eski ana parolayla acilabilir) birakilmaz. Hata olursa eski kasa aynen kalir. Cagiran basarida oturumu kilitler.
   */
  async rekeyComplete(
    s: OpenSession, id: string, kekB64: string, opId: string,
  ): Promise<{ ok: true; keyEpoch: number } | Fail> {
    const p = this.take('rekey', id);
    if (!p || p.epochId !== s.epochId || p.vaultId !== s.vaultId || p.keyEpoch !== s.keyEpoch) return { ok: false, code: 'STALE' };
    this.pending = null;
    const gen = this.cancelGen;
    let kek: Uint8Array | null = null;
    let newDek: Uint8Array | null = null;
    try {
      kek = b64decStrict(kekB64);
      const cur = await this.d.repo.readCurrent();
      if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' }; // okuma beklesinde clear/lock
      if (!cur) return { ok: false, code: 'INVALID_VAULT' };
      const cp = parseEnvelope(cur.bytes);
      if (cp.header.vaultId !== s.vaultId || cp.header.keyEpoch !== s.keyEpoch) return { ok: false, code: 'CONFLICT' };
      await openWithDek(cur.bytes, s.dek); // oturum anahtari gercekten bu kasayi aciyor mu
      const r = await rekeyVaultWithKek({ bytes: cur.bytes, dek: s.dek, kek, salt: p.salt, rng: this.rng });
      newDek = r.dek;
      if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' }; // kripto beklesinde clear/lock
      const op = await this.resealDeviceState(s, { vaultId: r.vaultId, keyEpoch: r.keyEpoch }, r.dek);
      if (this.cancelled(gen)) return { ok: false, code: 'CANCELLED' }; // commit karari oncesi son kontrol
      await this.d.repo.commit({
        expectedRevision: cur.revision, newBytes: r.bytes, opId, dropPrevious: true, ...(op ? { deviceState: op } : {}),
      });
      return { ok: true, keyEpoch: r.keyEpoch };
    } catch (e) {
      return { ok: false, code: mapVault(e) };
    } finally {
      kek?.fill(0);
      newDek?.fill(0);
    }
  }

  /** Cihaz durumunu yeni anahtar/epoch ile yeniden sifrele; bozuksa dokunma (acik sifirlama gerekir). */
  private async resealDeviceState(old: OpenSession, next: DeviceCtx, newDek: Uint8Array): Promise<DeviceStateOp | null> {
    const rec = await this.d.repo.readDeviceState();
    if (!rec) return null;
    try {
      const o = await openDeviceState(old.dek, { vaultId: old.vaultId, keyEpoch: old.keyEpoch }, rec.bytes);
      const rev = rec.stateRevision + 1;
      return { kind: 'write', expectedRevision: rec.stateRevision, bytes: await sealDeviceState(newDek, next, o.state, rev, this.rng), stateRevision: rev };
    } catch {
      return null; // bozuk/okunamayan durum: sahte onay uretilmez, bozuk kalir
    }
  }

  // ---------------------------------------------------------------- onceki anlik goruntuden kurtarma (A034, A035)

  /**
   * F04: kurtarma yolu yalniz yapisal RECOVERY_AVAILABLE durumunda degil; current yapisal gecerli ama
   * kriptografik olarak dogrulanamıyor iken (unlock AUTH_FAILED/VAULT_CORRUPT) de acik kullanici onayiyla
   * sunulur. Core'da KEK olmadan current'in kriptografik durumu bilinemez; karar complete'te KEK ile dogrulanir:
   * previous dogru parola ile acilirsa ve current gercekten bozuksa kurtarma ilerler; current saglamsa CONFLICT
   * (gereksiz geri alma yok); current desteklenmeyen (daha yeni) bicimdeyse A156 koruması korunur.
   */
  async recoverBegin(): Promise<{ ok: true; recoverId: string; salt: string } | Fail> {
    const insp = (await this.d.repo.inspect()).state;
    if (insp === 'RECOVERY_AVAILABLE') return this.recoverBeginPrev();
    // yapisal OK ama kriptografik dogrulanamıyor olabilir: previous saglam ve previous FARKLI bir kasanin
    // gecerli goruntusu oldugu surece kurtarma yolu sunulabilir (karar complete'te KEK ile)
    if (insp !== 'OK') return { ok: false, code: 'NOT_AVAILABLE' };
    return this.recoverBeginPrev();
  }

  private async recoverBeginPrev(): Promise<{ ok: true; recoverId: string; salt: string } | Fail> {
    const prev = await this.d.repo.readPrevious();
    if (!prev) return { ok: false, code: 'NOT_AVAILABLE' };
    let parsed;
    try {
      parsed = parseEnvelope(prev.bytes);
    } catch (e) {
      return { ok: false, code: mapVault(e) };
    }
    const id = this.id();
    this.set({ kind: 'recover', id, expires: this.d.now() + TRANSFER_TTL_MS, salt: parsed.salt });
    return { ok: true, recoverId: id, salt: b64enc(parsed.salt) };
  }

  /** Yalniz onceki anlik goruntu dogru ana parolayla acilirsa current olur; bozuk current 'corrupt' slotuna tasinir. */
  async recoverComplete(id: string, kekB64: string): Promise<{ ok: true } | Fail> {
    const p = this.take('recover', id);
    if (!p) return { ok: false, code: 'STALE' };
    this.pending = null;
    const gen = this.cancelGen;
    let kek: Uint8Array | null = null;
    try {
      kek = b64decStrict(kekB64);
      const k = kek;
      // F04: current'in kriptografik durumu KEK ile dogrulanir (yapisal inspect yeterli degil)
      const cur = await this.d.repo.readCurrent();
      if (!cur) return { ok: false, code: 'NOT_AVAILABLE' };
      // Yapisal olarak gecersiz current (utf8 'bozuk'): KEK'siz kriptografik kontrol imkansiz; kurtarma yolu
      // recoverFromPrevious(RECOVERY_AVAILABLE) sartıyla devam eder, teshis verify'dan gelir (AUTH_FAILED vs OK)
      const curStructurallyValid = (() => {
        try {
          parseEnvelope(cur.bytes);
          return true;
        } catch (e) {
          if (e instanceof VaultError && e.code === 'UNSUPPORTED_FORMAT') throw new VaultError('UNSUPPORTED_FORMAT'); // A156: geri donusturme yok
          return false;
        }
      })();
      let curOpens = false;
      if (curStructurallyValid) {
        try {
          (await openVaultWithKek(cur.bytes, k)).dek.fill(0);
          curOpens = true; // current saglam: kurtarma gereksiz
        } catch {
          curOpens = false; // current kriptografik bozuk veya baska ana parolaya ait: kurtarma onayli
        }
      }
      if (curOpens) return { ok: false, code: 'CONFLICT' }; // gereksiz geri alma yok; durum 'uygun degil' diye gizlenmez
      // F04: current acilamadi (yapisal gecersiz veya KEK ile acilamayan gecerli bicim) -> kurtarma yolu
      // corrupt-current onayli acilir; UNSUPPORTED zaten yukarida reddedildi (A156)
      await this.d.repo.recoverFromPrevious(async (bytes) => {
        if (this.cancelled(gen)) throw new VaultError('CONFLICT'); // verify beklesinde iptal: CAS yazimi baslamaz
        (await openVaultWithKek(bytes, k)).dek.fill(0);
      }, { allowCorruptCurrent: true });
      return { ok: true };
    } catch (e) {
      if (e instanceof VaultError && e.code === 'NO_VAULT') return { ok: false, code: 'NOT_AVAILABLE' };
      if (e instanceof VaultError && e.code === 'CONFLICT') return { ok: false, code: 'CONFLICT' }; // kasa degisti: durum 'uygun degil' diye gizlenmez
      return { ok: false, code: mapVault(e) };
    } finally {
      kek?.fill(0);
    }
  }

  // ---------------------------------------------------------------- yikici sifirlama (A133)

  resetBegin(): { ok: true; resetId: string; phrase: string; ttlSeconds: number } {
    const id = this.id();
    this.set({ kind: 'reset', id, expires: this.d.now() + 60_000 });
    return { ok: true, resetId: id, phrase: RESET_PHRASE, ttlSeconds: 60 };
  }

  /** Ikinci asama: kelimenin birebir yazilmasi ve ilk asamanin kimligi gerekir. Yanlis kelime akisi tuketmez. */
  async resetConfirm(id: string, phrase: string): Promise<{ ok: true } | Fail> {
    const p = this.take('reset', id);
    if (!p) return { ok: false, code: 'STALE' };
    if (phrase !== RESET_PHRASE) return { ok: false, code: 'CONFIRM_REQUIRED' };
    this.pending = null;
    try {
      await this.d.repo.wipeAll();
      return { ok: true };
    } catch (e) {
      return { ok: false, code: mapVault(e) };
    }
  }
}

