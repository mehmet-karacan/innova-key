import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { TransferService } from '../../src/core/transfer';
import { UnlockService } from '../../src/core/unlock';
import { DEFAULT_LIMITS, SessionManager, type SessionPlatform, type SessionRecord } from '../../src/core/session';
import { b64decStrict, b64enc, utf8 } from '../../src/vault/bytes';
import { aeadSeal, createVault, openVault } from '../../src/vault/crypto';
import { aadData, aadWrap, buildHeader, parseEnvelope, serializeEnvelope, serializeHeader } from '../../src/vault/format';
import { VaultError } from '../../src/vault/errors';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';
import { emptyPayload } from '../../src/vault/schema';
import { entry, fastKdf, MASTER, payloadWith } from '../helpers';

const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string }) => e.code ?? 'THROWN');

function platform() {
  const st = { rec: undefined as unknown, now: 1_800_000_000_000, n: 0 };
  const p: SessionPlatform = {
    now: () => st.now,
    getSession: async () => st.rec,
    setSession: async (r: SessionRecord) => { st.rec = structuredClone(r); },
    clearSession: async () => { st.rec = undefined; },
    restrictAccess: async () => undefined,
    osIdleState: async () => 'active',
    scheduleAlarm: async () => undefined,
    randomHex: (n) => (++st.n).toString(16).padStart(n * 2, '0'),
  };
  return { st, p };
}

/** current'i yapisal olarak GECERLI ama kriptografik olarak bozuk yapar: ciphertext/tag baytlari bozulur. */
async function corruptCiphertext(factory: IDBFactory): Promise<void> {
  const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
  await new Promise<void>((res) => {
    const tx = db.transaction('snapshots', 'readwrite');
    const st = tx.objectStore('snapshots');
    const g = st.get('current');
    g.onsuccess = () => {
      const cur = g.result as { bytes: Uint8Array } | undefined;
      if (!cur) return;
      const parsed = parseEnvelope(cur.bytes!);
      // son tag baytini boz: yapisal parse gecerli kaliyor (b64 + JSON + canonical zaten hesaplandi)
      const ct = new Uint8Array(parsed.ciphertext);
      ct[ct.length - 1] = ct[ct.length - 1]! ^ 0xff;
      cur.bytes = serializeEnvelope({ headerBytes: parsed.headerBytes, wrappedKey: parsed.wrappedKey, revision: parsed.revision, payloadIv: parsed.payloadIv, ciphertext: ct });
      st.put(cur!);
    };
    tx.oncomplete = () => res();
  });
  db.close();
}

/** yapisal gecerli + kriptografik bozuk vault: b64/JSON/canonical duzgun, ciphertext/tag bozuk */
async function forgeCorruptCiphertext(master: string): Promise<Uint8Array> {
  const salt = new Uint8Array(16).fill(3);
  const dek = new Uint8Array(32).fill(5);
  const wrapIv = new Uint8Array(12).fill(1);
  const payloadIv = new Uint8Array(12).fill(2);
  const headerBytes = serializeHeader(buildHeader({ vaultId: crypto.randomUUID(), keyEpoch: 1, salt, wrapIv }));
  const kekRaw = await fastKdf.derive(master.normalize('NFC'), salt);
  const wrappedKey = await aeadSeal(kekRaw, wrapIv, dek, aadWrap(headerBytes));
  const good = await aeadSeal(dek, payloadIv, utf8('{"schemaVersion":1,"entries":[],"preferences":{"autoFillEnabled":true}}'), aadData(headerBytes, wrappedKey, 1));
  const ct = new Uint8Array(good);
  ct[ct.length - 1] = ct[ct.length - 1]! ^ 0xff; // tag bozuk
  return serializeEnvelope({ headerBytes, wrappedKey, revision: 1, payloadIv, ciphertext: ct });
}

describe('F04/PROD-014: yapisal OK ile kriptografik butunluk ayrimi', () => {
  it('dogru parola + bozuk payload tag: AUTH_FAILED degil VAULT_CORRUPT; yanlis parola AUTH_FAILED kaliyor', async () => {
    const corrupt = await forgeCorruptCiphertext(MASTER);
    // dogru parola: unwrap OK, payload tag bozuk -> VAULT_CORRUPT (ana parola dogru, veri bozuk)
    const { openVault: ov } = await import('../../src/vault/crypto');
    await expect(ov(corrupt, MASTER, fastKdf)).rejects.toMatchObject({ code: 'VAULT_CORRUPT' });
    // yanlis parola: unwrap da basarisiz -> AUTH_FAILED (parola yanlis; veri hakkinda iddia yok)
    await expect(ov(corrupt, 'farkli yanlis parola', fastKdf)).rejects.toMatchObject({ code: 'AUTH_FAILED' });
  });

  it('current ciphertext bozuk + previous saglam: unlock AUTH_FAILED/VARUNT_CORRUPT, recoverBegin kurtarma yolunu acar', async () => {
    const factory = new IDBFactory();
    const repo = await VaultRepository.open(factory);
    const svc = new VaultService(repo, fastKdf);
    const s = await svc.create(MASTER);
    await svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'v2' })] }), { opId: 'r2' });
    await svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'v3' })] }), { opId: 'r3' });
    await corruptCiphertext(factory); // current yapisal gecerli, kriptografik bozuk
    expect(parseEnvelope((await repo.readCurrent())!.bytes)).toBeDefined(); // yapisal OK
    expect(await code(svc.unlock(MASTER))).toBe('VAULT_CORRUPT'); // dogru parola, bozuk veri
    expect((await repo.inspect()).state).toBe('OK'); // yapisal inspect bozulmayi goremaz (F04 kok nedeni)

    const clock = { now: 1_000_000 };
    const t = new TransferService({ repo, now: () => clock.now, exportAllowed: async () => true });
    const b = await t.recoverBegin();
    expect(b.ok).toBe(true); // F04: eski kaynakta NOT_AVAILABLE (inspect OK diyordu)
    if (!b.ok) return;
    // yanlis parola ile kurtarma: verify'da AUTH_FAILED, sifir yazim; recoverFromPrevious akisi iptal
    expect(await t.recoverComplete(b.recoverId, b64enc(await fastKdf.derive('yanlis parola', b64decStrict(b.salt))))).toEqual({ ok: false, code: 'AUTH_FAILED' });
    const b2 = await t.recoverBegin();
    if (!b2.ok) throw new Error('begin2');
    expect(await t.recoverComplete(b2.recoverId, b64enc(await fastKdf.derive(MASTER, b64decStrict(b2.salt))))).toEqual({ ok: true });
    expect((await repo.inspect()).state).toBe('OK');
    expect((await svc.read(await svc.unlock(MASTER))).payload.entries[0]!.title).toBe('v2');
    expect((await repo.rawSlots()).corrupt).toBeDefined(); // bozuk current silinmedi
  });

  it('current SAGLAM iken kullanci onayli koruma-recovery denemesi: complete CONFLICT (gereksiz geri alma yok)', async () => {
    const factory = new IDBFactory();
    const repo = await VaultRepository.open(factory);
    const svc = new VaultService(repo, fastKdf);
    const s = await svc.create(MASTER);
    await svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'v2' })] }), { opId: 'r2' }); // previous olusur
    const clock = { now: 1_000_000 };
    const t = new TransferService({ repo, now: () => clock.now, exportAllowed: async () => true });
    // F04: begin yolu previous saglam oldugu surece acik (current'in kriptografik durumu core'da KEK'siz bilinemez)
    const b = await t.recoverBegin();
    expect(b.ok).toBe(true); // eski kaynakta begin NOT_AVAILABLE
    if (!b.ok) return;
    expect(await t.recoverComplete(b.recoverId, b64enc(await fastKdf.derive(MASTER, b64decStrict(b.salt)))))
      .toEqual({ ok: false, code: 'CONFLICT' }); // current KEK ile aciliyor: gereksiz geri alma yok
    expect((await repo.inspect()).state).toBe('OK'); // hicbir sey degismedi
  });
});

describe('F04: UnlockService VAULT_CORRUPT teshisi (worker alti)', () => {
  it('dogru KEK + bozuk current: complete VAULT_CORRUPT doner; oturum acilmaz', async () => {
    const repo = await VaultRepository.open(new IDBFactory());
    const { bytes } = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: bytes, opId: 'init' });
    const { st, p } = platform();
    const sm = new SessionManager(p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    const svc = new UnlockService(repo, sm);
    const kekFor = async (master: string, saltB64: string) => b64enc(await fastKdf.derive(master.normalize('NFC'), b64decStrict(saltB64)));

    const b1 = await svc.begin('ui', 'unlock');
    if (!b1.ok) throw new Error('begin');
    // current'i boz (begin sonrasi): yapisal gecerli kaliyor
    const cur = (await repo.readCurrent())!;
    const parsed = parseEnvelope(cur.bytes);
    const ct = new Uint8Array(parsed.ciphertext);
    ct[ct.length - 1] = ct[ct.length - 1]! ^ 0xff;
    const broken = serializeEnvelope({ headerBytes: parsed.headerBytes, wrappedKey: parsed.wrappedKey, revision: parsed.revision, payloadIv: parsed.payloadIv, ciphertext: ct });
    await repo.commit({ expectedRevision: parsed.revision, newBytes: broken, opId: 'corrupt-write', allowReplace: true });
    const r = await svc.complete(b1.attemptId, await kekFor(MASTER, b1.salt));
    expect(r.ok).toBe(false); // oturum acilmaz
    expect(r.ok ? 'OK' : r.code).toBe('VAULT_CORRUPT'); // teshis: parola dogru, veri bozuk
    expect((await sm.status()).state).toBe('LOCKED'); // oturum acilmaz
  });
});
