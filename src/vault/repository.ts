import { equalBytes } from './bytes';
import { LIMITS } from './constants';
import { VaultError } from './errors';
import { parseEnvelope } from './format';

const DB_NAME = 'innova-anahtar';
const DB_VERSION = 1;
const SCHEMA_VERSION = 1;

type Slot = 'current' | 'previous' | 'corrupt' | 'corrupt2';

/** Yalniz hassas olmayan alanlar acik: vaultId zaten header'da aciktir. Icerik bayt'lari sifrelidir. */
interface SnapshotRecord {
  slot: Slot;
  bytes: Uint8Array;
  revision: number;
  keyEpoch: number;
  vaultId: string;
  opId: string | null;
}
interface DeviceRecord {
  key: 'state';
  bytes: Uint8Array;
  stateRevision: number;
}

export type CommitStatus = 'COMMITTED' | 'ALREADY_APPLIED';

/** Kasa degisimi ile AYNI transaction'da cihaz durumuna uygulanacak islem (yari uygulanmis hal olmaz). */
export type DeviceStateOp =
  | { kind: 'clear' }
  | { kind: 'write'; expectedRevision: number | null; bytes: Uint8Array; stateRevision: number };

export interface CommitExtras {
  /** Eski current 'previous' yerine 'corrupt' slotuna tasinir; mevcut previous korunur (current bozukken kurtarma yolunu bozmamak icin). */
  quarantineCurrent?: boolean;
  /** Rekey: eski ana parolayla acilabilen onceki anlik goruntu kalmaz. */
  dropPrevious?: boolean;
  deviceState?: DeviceStateOp;
}
export type InspectState = 'EMPTY' | 'OK' | 'RECOVERY_AVAILABLE' | 'BOTH_INVALID' | 'UNSUPPORTED';

function mapError(e: unknown): VaultError {
  if (e instanceof VaultError) return e;
  const name = (e as { name?: string } | null)?.name;
  if (name === 'QuotaExceededError') return new VaultError('QUOTA');
  if (name === 'VersionError') return new VaultError('UNSUPPORTED_SCHEMA');
  return new VaultError('INVALID_VAULT');
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('snapshots', { keyPath: 'slot' });
      db.createObjectStore('deviceState', { keyPath: 'key' });
      const meta = db.createObjectStore('meta', { keyPath: 'key' });
      meta.put({ key: 'schema', version: SCHEMA_VERSION });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(mapError(req.error));
    req.onblocked = () => reject(new VaultError('CONFLICT'));
  });
}

const reqP = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(mapError(r.error));
  });

/** Gecerli mi / daha yeni-desteklenmeyen mi / bozuk mu. Desteklenmeyen biçim bozuk sayilmaz: veri yazilmaz, kurtarma sunulmaz (A156). */
function classify(bytes: Uint8Array | undefined): 'VALID' | 'UNSUPPORTED' | 'INVALID' {
  if (!bytes) return 'INVALID';
  try {
    parseEnvelope(bytes);
    return 'VALID';
  } catch (e) {
    return e instanceof VaultError && e.code === 'UNSUPPORTED_FORMAT' ? 'UNSUPPORTED' : 'INVALID';
  }
}

function validOrNull(bytes: Uint8Array | undefined): ReturnType<typeof parseEnvelope> | null {
  if (!bytes) return null;
  try {
    return parseEnvelope(bytes);
  } catch {
    return null;
  }
}

/** F04: current yapisal olarak gecerli mi (kriptografik durum KEK'siz bilinemez; cagiran dogrular). */
function curValidFormat(bytes: Uint8Array | undefined): boolean {
  return !!bytes && !!validOrNull(bytes);
}

export class VaultRepository {
  private constructor(private readonly db: IDBDatabase) {}

  static async open(factory: IDBFactory = indexedDB): Promise<VaultRepository> {
    const db = await openDb(factory);
    const repo = new VaultRepository(db);
    const meta = (await reqP(db.transaction('meta').objectStore('meta').get('schema'))) as { version?: number } | undefined;
    if (meta?.version !== SCHEMA_VERSION) {
      db.close();
      throw new VaultError('UNSUPPORTED_SCHEMA'); // desteklenmeyen schema guvenli durur, veri degismez
    }
    return repo;
  }

  close(): void {
    this.db.close();
  }

  private async get(slot: Slot): Promise<SnapshotRecord | undefined> {
    return (await reqP(this.db.transaction('snapshots').objectStore('snapshots').get(slot))) as SnapshotRecord | undefined;
  }

  async readCurrent(): Promise<{ bytes: Uint8Array; revision: number; opId: string | null } | null> {
    const r = await this.get('current');
    return r ? { bytes: r.bytes, revision: r.revision, opId: r.opId } : null;
  }

  async readPrevious(): Promise<{ bytes: Uint8Array; revision: number } | null> {
    const r = await this.get('previous');
    return r ? { bytes: r.bytes, revision: r.revision } : null;
  }

  /** Ham slotlar: harici yedek/kurtarma yolu icin (silme veya degistirme yapmaz). */
  async rawSlots(): Promise<Partial<Record<Slot, Uint8Array>>> {
    const out: Partial<Record<Slot, Uint8Array>> = {};
    for (const s of ['current', 'previous', 'corrupt', 'corrupt2'] as const) {
      const r = await this.get(s);
      if (r) out[s] = r.bytes;
    }
    return out;
  }

  /** Ham current kaydinin ust verisi (bozuk olsa da CAS icin revizyon). */
  async currentMeta(): Promise<{ revision: number } | null> {
    const r = await this.get('current');
    return r ? { revision: r.revision } : null;
  }

  /**
   * Yikici sifirlama: tum anlik goruntuler ve cihaz durumu tek transaction'da silinir; sema kaydi korunur.
   * Cagiran iki asamali kullanici onayindan sorumludur.
   */
  async wipeAll(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(['snapshots', 'deviceState'], 'readwrite');
      tx.objectStore('snapshots').clear();
      tx.objectStore('deviceState').clear();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(mapError(tx.error));
    });
  }

  /** Salt-okunur durum degerlendirmesi. Otomatik bos kasa yaratmaz, hicbir sey yazmaz. */
  async inspect(): Promise<{ state: InspectState }> {
    const cur = await this.get('current');
    const prev = await this.get('previous');
    if (!cur && !prev) return { state: 'EMPTY' };
    const k = classify(cur?.bytes);
    if (k === 'VALID') return { state: 'OK' };
    if (k === 'UNSUPPORTED') return { state: 'UNSUPPORTED' }; // onceki goruntuye sessiz donus yok: yeni surum verisi kaybolurdu
    return { state: validOrNull(prev?.bytes) ? 'RECOVERY_AVAILABLE' : 'BOTH_INVALID' };
  }

  /**
   * Compare-and-swap yazim. Tek readwrite transaction; sifreleme transaction disinda bitmis olmali.
   * expectedRevision null => ilk kasa (current yok). Uyusmazlik => CONFLICT (kor son-yazan-kazan yok).
   */
  commit(p: { expectedRevision: number | null; newBytes: Uint8Array; opId: string; allowReplace?: boolean } & CommitExtras): Promise<CommitStatus> {
    if (p.newBytes.length > LIMITS.fileBytes) return Promise.reject(new VaultError('TOO_LARGE'));
    let parsed: ReturnType<typeof parseEnvelope>;
    try {
      parsed = parseEnvelope(p.newBytes);
    } catch (e) {
      return Promise.reject(mapError(e));
    }
    const monotonic = parsed.revision === (p.expectedRevision ?? 0) + 1;
    if (!monotonic && !p.allowReplace) return Promise.reject(new VaultError('INVALID_INPUT'));

    return new Promise<CommitStatus>((resolve, reject) => {
      const tx = this.db.transaction(['snapshots', 'deviceState'], 'readwrite');
      const store = tx.objectStore('snapshots');
      const dev = tx.objectStore('deviceState');
      let outcome: CommitStatus | VaultError = 'COMMITTED';
      const fail = (e: unknown) => {
        outcome = mapError(e);
        try {
          tx.abort();
        } catch {
          /* zaten sonlanmis */
        }
      };
      try {
        const getReq = store.get('current');
        getReq.onsuccess = () => {
          try {
            const cur = getReq.result as SnapshotRecord | undefined;
            if (cur && cur.opId === p.opId && cur.revision === parsed.revision) {
              outcome = 'ALREADY_APPLIED'; // commit olmus, cevap kaybolmus: yinelenen yazim yok
              return;
            }
            if ((cur?.revision ?? null) !== p.expectedRevision) return fail(new VaultError('CONFLICT'));
            if (cur && !p.allowReplace && (cur.vaultId !== parsed.header.vaultId || parsed.header.keyEpoch < cur.keyEpoch)) {
              return fail(new VaultError('CONFLICT'));
            }
            const applyDevice = () => {
              if (!p.deviceState) return;
              if (p.deviceState.kind === 'clear') {
                dev.delete('state');
                return;
              }
              const op = p.deviceState;
              const dr = dev.get('state');
              dr.onsuccess = () => {
                try {
                  const d = dr.result as DeviceRecord | undefined;
                  if ((d?.stateRevision ?? null) !== op.expectedRevision) return fail(new VaultError('CONFLICT'));
                  dev.put({ key: 'state', bytes: op.bytes, stateRevision: op.stateRevision } satisfies DeviceRecord);
                } catch (e) {
                  fail(e);
                }
              };
              dr.onerror = () => fail(dr.error);
            };
            if (p.dropPrevious) store.delete('previous');
            if (cur) {
              if (p.quarantineCurrent) {
                // onceki karantina kopyasi ezilmez: 'corrupt2'ye tasinir
                const gc = store.get('corrupt');
                gc.onsuccess = () => {
                  if (gc.result) store.put({ ...(gc.result as SnapshotRecord), slot: 'corrupt2' } satisfies SnapshotRecord);
                  store.put({ ...cur, slot: 'corrupt' } satisfies SnapshotRecord);
                };
                gc.onerror = () => fail(gc.error);
              }
              else if (!p.dropPrevious) store.put({ ...cur, slot: 'previous' } satisfies SnapshotRecord);
            }
            applyDevice();
            store.put({
              slot: 'current', bytes: p.newBytes, revision: parsed.revision, keyEpoch: parsed.header.keyEpoch,
              vaultId: parsed.header.vaultId, opId: p.opId,
            } satisfies SnapshotRecord);
          } catch (e) {
            fail(e);
          }
        };
        getReq.onerror = () => fail(getReq.error);
      } catch (e) {
        fail(e);
      }
      tx.oncomplete = () => (outcome instanceof VaultError ? reject(outcome) : resolve(outcome)); // 'complete' olmadan basari yok
      tx.onabort = () => reject(outcome instanceof VaultError ? outcome : mapError(tx.error));
      tx.onerror = () => {
        if (!(outcome instanceof VaultError)) outcome = mapError(tx.error);
      };
    });
  }

  /**
   * Acik kullanici kurtarma akisi: yalniz previous, cagiranin verify() ile (tag dogrulamali unlock) onayladigi
   * durumda current olur. Bozuk current silinmez, 'corrupt' slotuna tasinir.
   *
   * F03/PROD-012: verify() uzun asenkron bir bekleyistir (KDF). Bu bekleyis sirasinda baska bir gecerli
   * yazim/rekey/rakip kurtarma current veya previous'i degistirirse, eski kurtarma plani yeni current'i
   * eski revizyona dondurmustur. Plan kimligi (previous ve current kaydinin bayt/revizyon/vaultId/keyEpoch/
   * opId) verify ONCESI alinir; yazim transaction'i ICERISINDE ayni kayitlar yeniden okunup birebir
   * karsilastirilir. Fark varsa CONFLICT ve sifir yazim.
   *
   * F04/allowCorruptCurrent: current yapisal olarak gecerli ama kriptografik olarak dogrulanamıyor olabilir
   * (inspect yalniz yapida bakar, OK der). Cagiran (TransferService.recoverComplete) KEK ile current'in
   * gercekten acilamadigini dogruladıysa bu bayrakla kurtarma yolu acilir; UNSUPPORTED (daha yeni bicim)
   * yine de reddedilir (A156) ve previous baytlari birebir dogrulanmadan yazim yapilmaz.
   */
  async recoverFromPrevious(
    verify: (previousBytes: Uint8Array) => Promise<void>,
    opts: { allowCorruptCurrent?: boolean } = {},
  ): Promise<void> {
    const prev = await this.get('previous');
    if (!prev || !validOrNull(prev.bytes)) throw new VaultError('NO_VAULT');
    const parsedPrev = validOrNull(prev.bytes)!;
    const insp = await this.inspect();
    const corruptCurrentOk = opts.allowCorruptCurrent === true && insp.state === 'OK' && !!curValidFormat(prev.bytes);
    if (insp.state !== 'RECOVERY_AVAILABLE' && !corruptCurrentOk) {
      throw new VaultError('CONFLICT'); // gereksiz geri alma yok; desteklenmeyen (daha yeni) kasa asla geri alinmaz (A156)
    }
    // Kurtarma plani kimligi: verify sonrasi transaction'da yeniden okunan kayitlarla karsilastirilir
    const prevIdentity = { revision: prev.revision, vaultId: parsedPrev.header.vaultId, keyEpoch: parsedPrev.header.keyEpoch };
    const curPlan = await this.get('current');
    const curIdentity = curPlan ? { revision: curPlan.revision, vaultId: curPlan.vaultId, keyEpoch: curPlan.keyEpoch, opId: curPlan.opId ?? null } : null;
    await verify(prev.bytes); // AUTH_FAILED ise hicbir yazim olmaz
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(['snapshots'], 'readwrite');
      const st = tx.objectStore('snapshots');
      let err: VaultError | null = null;
      let decided = false;
      let done = 0;
      let curNow: SnapshotRecord | undefined;
      let prevNow: SnapshotRecord | undefined;
      const fail = (e: VaultError) => {
        if (decided) return;
        decided = true;
        err = e;
        try {
          tx.abort();
        } catch {
          /* zaten sonlanmis */
        }
      };
      const proceed = () => {
        if (decided) return;
        if (done < 2) return; // her iki get de tamamlanmali
        // previous: planin baytlari/revizyonu/kimligi ile birebir ayni olmali
        const prevOk = !!prevNow && prevNow.revision === prevIdentity.revision &&
          prevNow.vaultId === prevIdentity.vaultId && prevNow.keyEpoch === prevIdentity.keyEpoch &&
          equalBytes(prevNow.bytes, prev.bytes);
        // current: plan anindaki kaydinin (varsa) birebir aynisi olmali; yoksa henuz yok olmali
        const curOk = curIdentity
          ? !!curNow && curNow.revision === curIdentity.revision && curNow.vaultId === curIdentity.vaultId &&
            curNow.keyEpoch === curIdentity.keyEpoch && (curNow.opId ?? null) === curIdentity.opId &&
            equalBytes(curNow.bytes, curPlan!.bytes)
          : !curNow;
        if (!prevOk || !curOk) {
          fail(new VaultError('CONFLICT')); // durum degisti: eski plan yazamaz, sifir yan etki
          return;
        }
        decided = true;
        const gc = st.get('corrupt');
        gc.onsuccess = () => {
          if (gc.result) st.put({ ...(gc.result as SnapshotRecord), slot: 'corrupt2' } satisfies SnapshotRecord); // onceki karantina kopyasi ezilmez
          if (curNow) st.put({ ...curNow, slot: 'corrupt' } satisfies SnapshotRecord);
          st.put({ ...prevNow!, slot: 'current', opId: null } satisfies SnapshotRecord);
        };
        gc.onerror = () => fail(mapError(gc.error));
      };
      const onDone = (r: IDBRequest<unknown>) => {
        if (r.error) {
          fail(mapError(r.error));
          return;
        }
        done += 1;
        proceed();
      };
      const g = st.get('current');
      const gp = st.get('previous');
      g.onsuccess = () => { curNow = g.result as SnapshotRecord | undefined; onDone(g); };
      g.onerror = () => onDone(g);
      gp.onsuccess = () => { prevNow = gp.result as SnapshotRecord | undefined; onDone(gp); };
      gp.onerror = () => onDone(gp);
      tx.oncomplete = () => (err ? reject(err) : resolve());
      tx.onabort = () => reject(err ?? mapError(tx.error));
    });
  }

  async readDeviceState(): Promise<{ bytes: Uint8Array; stateRevision: number } | null> {
    const r = (await reqP(this.db.transaction('deviceState').objectStore('deviceState').get('state'))) as DeviceRecord | undefined;
    return r ? { bytes: r.bytes, stateRevision: r.stateRevision } : null;
  }

  async writeDeviceState(expectedRevision: number | null, bytes: Uint8Array, stateRevision: number): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(['deviceState'], 'readwrite');
      const st = tx.objectStore('deviceState');
      let err: VaultError | null = null;
      const g = st.get('state');
      g.onsuccess = () => {
        const cur = g.result as DeviceRecord | undefined;
        if ((cur?.stateRevision ?? null) !== expectedRevision) {
          err = new VaultError('CONFLICT');
          tx.abort();
          return;
        }
        st.put({ key: 'state', bytes, stateRevision } satisfies DeviceRecord);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(err ?? mapError(tx.error));
    });
  }

  /** Test/denetim yardimcisi: tum kalici degerlerin ham bayt dokumu (plaintext sizinti testi). */
  async dumpAllBytes(): Promise<Uint8Array[]> {
    const out: Uint8Array[] = [];
    for (const name of ['snapshots', 'deviceState', 'meta'] as const) {
      const all = (await reqP(this.db.transaction(name).objectStore(name).getAll())) as Array<Record<string, unknown>>;
      for (const rec of all) out.push(new TextEncoder().encode(JSON.stringify(rec, (_k, v) => (v instanceof Uint8Array ? Array.from(v) : v))));
      for (const rec of all) for (const v of Object.values(rec)) if (v instanceof Uint8Array) out.push(v);
    }
    return out;
  }
}

export { equalBytes };
