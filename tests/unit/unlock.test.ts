import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, SessionManager, type SessionPlatform, type SessionRecord } from '../../src/core/session';
import { UnlockService } from '../../src/core/unlock';
import { b64decStrict, b64enc } from '../../src/vault/bytes';
import { createVault, rekeyVault } from '../../src/vault/crypto';
import { VaultRepository } from '../../src/vault/repository';
import { KdfCancelled, KdfRunner, type KdfWorkerLike } from '../../src/ui/kdf-runner';
import { emptyPayload } from '../../src/vault/schema';
import { fastKdf, MASTER } from '../helpers';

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

async function setup() {
  const repo = await VaultRepository.open(new IDBFactory());
  const { bytes } = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
  await repo.commit({ expectedRevision: null, newBytes: bytes, opId: 'init' });
  const { st, p } = platform();
  const sm = new SessionManager(p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
  await sm.bootstrap();
  const svc = new UnlockService(repo, sm);
  const kekFor = async (master: string, saltB64: string) => b64enc(await fastKdf.derive(master.normalize('NFC'), b64decStrict(saltB64)));
  return { repo, sm, svc, st, kekFor, bytes };
}

describe('UnlockService (ana parola core\'a gelmez; yalniz KEK)', () => {
  it('dogru KEK oturum acar; yanlis KEK AUTH_FAILED ve kasa/slotlar degismez', async () => {
    const { repo, svc, sm, kekFor } = await setup();
    const before = (await repo.rawSlots()).current!;

    const b1 = await svc.begin('ui', 'unlock');
    if (!b1.ok) throw new Error('begin');
    expect(await svc.complete(b1.attemptId, await kekFor('yanlis ana parola 123456', b1.salt))).toEqual({ ok: false, code: 'AUTH_FAILED' });
    expect((await sm.status()).state).toBe('LOCKED');
    expect(Buffer.from((await repo.rawSlots()).current!).equals(Buffer.from(before))).toBe(true);

    const b2 = await svc.begin('ui', 'unlock');
    if (!b2.ok) throw new Error('begin');
    const r = await svc.complete(b2.attemptId, await kekFor(MASTER, b2.salt));
    expect(r.ok).toBe(true);
    expect((await sm.status()).state).toBe('UNLOCKED');
  });

  it('deneme tek kullanimlik; kilit sonrasi gec gelen dogru KEK oturum acamaz', async () => {
    const { svc, sm, kekFor } = await setup();
    const b = await svc.begin('ui', 'unlock');
    if (!b.ok) throw new Error('begin');
    const kek = await kekFor(MASTER, b.salt);
    await sm.lock('MANUAL'); // KDF sirasinda kilit
    expect(await svc.complete(b.attemptId, kek)).toEqual({ ok: false, code: 'STALE_ATTEMPT' });
    expect((await sm.status()).state).toBe('LOCKED');

    const b2 = await svc.begin('ui', 'unlock');
    if (!b2.ok) throw new Error('begin');
    const k2 = await kekFor(MASTER, b2.salt);
    expect((await svc.complete(b2.attemptId, k2)).ok).toBe(true);
    expect(await svc.complete(b2.attemptId, k2)).toEqual({ ok: false, code: 'STALE_ATTEMPT' });
  });

  it('iki UI cakisirsa yalniz sonuncu deneme gecerli', async () => {
    const { svc, kekFor, sm } = await setup();
    const a = await svc.begin('ui-A', 'unlock');
    const b = await svc.begin('ui-B', 'unlock');
    if (!a.ok || !b.ok) throw new Error('begin');
    expect(await svc.complete(a.attemptId, await kekFor(MASTER, a.salt))).toEqual({ ok: false, code: 'STALE_ATTEMPT' });
    expect((await sm.status()).state).toBe('LOCKED');
    expect((await svc.complete(b.attemptId, await kekFor(MASTER, b.salt))).ok).toBe(true);
  });

  it('begin ile complete arasinda rekey olursa (vault degisti) deneme gecersiz', async () => {
    const { svc, repo, kekFor, sm } = await setup();
    const b = await svc.begin('ui', 'unlock');
    if (!b.ok) throw new Error('begin');
    const kek = await kekFor(MASTER, b.salt);
    // baska bir baglamda rekey commit edilir
    const cur = (await repo.readCurrent())!;
    const u = await (await import('../../src/vault/crypto')).openVault(cur.bytes, MASTER, fastKdf);
    const re = await rekeyVault({ bytes: cur.bytes, dek: u.dek, newMaster: 'Baska Yeni Ana Parola 2026!', kdf: fastKdf });
    await repo.commit({ expectedRevision: cur.revision, newBytes: re.bytes, opId: 'rekey-1' });
    expect(await svc.complete(b.attemptId, kek)).toEqual({ ok: false, code: 'CONFLICT' });
    expect((await sm.status()).state).toBe('LOCKED');
  });

  it('bozuk/eksik kasa durumlari ayri kodlarla bildirilir; bos kasa kendiliginden olusmaz', async () => {
    const empty = await VaultRepository.open(new IDBFactory());
    const { p } = platform();
    const sm = new SessionManager(p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    expect(await new UnlockService(empty, sm).begin('ui', 'unlock')).toEqual({ ok: false, code: 'NO_VAULT' });
    expect((await empty.inspect()).state).toBe('EMPTY');
  });

  it('reauth: kilitliyken baslatilamaz; acikken dogru KEK ile tazelenir, yanlisla tazelenmez', async () => {
    const { svc, kekFor, sm, st } = await setup();
    expect(await svc.begin('ui', 'reauth')).toEqual({ ok: false, code: 'LOCKED' });
    const b = await svc.begin('ui', 'unlock');
    if (!b.ok) throw new Error('begin');
    const first = await svc.complete(b.attemptId, await kekFor(MASTER, b.salt));
    expect(first.ok).toBe(true);

    st.now += 130_000;
    expect((await sm.guard({ fresh: true })).ok).toBe(false);
    const bad = await svc.begin('ui', 'reauth');
    if (!bad.ok) throw new Error('reauth');
    expect(await svc.complete(bad.attemptId, await kekFor('yanlis parola numarasi 9', bad.salt))).toEqual({ ok: false, code: 'AUTH_FAILED' });
    expect((await sm.guard({ fresh: true })).ok).toBe(false);
    const good = await svc.begin('ui', 'reauth');
    if (!good.ok) throw new Error('reauth');
    expect((await svc.complete(good.attemptId, await kekFor(MASTER, good.salt))).ok).toBe(true);
    expect((await sm.guard({ fresh: true })).ok).toBe(true);
  });

  it('kisa/bozuk KEK ve gecersiz base64 reddedilir', async () => {
    const { svc, sm } = await setup();
    const b = await svc.begin('ui', 'unlock');
    if (!b.ok) throw new Error('begin');
    const r = await svc.complete(b.attemptId, 'not base64!!');
    expect(r.ok).toBe(false);
    expect((await sm.status()).state).toBe('LOCKED');
    // kisa (16 bayt) KEK de reddedilir
    const b2 = await svc.begin('ui', 'unlock');
    if (!b2.ok) throw new Error('begin');
    expect((await svc.complete(b2.attemptId, b64enc(new Uint8Array(16)))).ok).toBe(false);
    expect((await sm.status()).state).toBe('LOCKED');
  });
});

// ---- KdfRunner ----
class FakeWorker implements KdfWorkerLike {
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  terminated = false;
  last: { attemptId: string } | null = null;
  postMessage(msg: unknown) { this.last = msg as { attemptId: string }; }
  terminate() { this.terminated = true; }
  reply(data: unknown) { this.onmessage?.({ data }); }
}

describe('KdfRunner (A026/A050: iptal, sonlandirma, gec sonuc)', () => {
  const key = new Uint8Array(32).fill(5);

  it('cancel() worker\'i sonlandirir ve bekleyeni KdfCancelled ile reddeder; gec sonuc etkisiz', async () => {
    const workers: FakeWorker[] = [];
    const runner = new KdfRunner(() => { const w = new FakeWorker(); workers.push(w); return w; });
    const p = runner.derive('parola', new Uint8Array(16));
    const w = workers[0]!;
    runner.cancel();
    await expect(p).rejects.toBeInstanceOf(KdfCancelled);
    expect(w.terminated).toBe(true);
    expect(runner.active).toBe(false);
    w.reply({ type: 'done', attemptId: w.last!.attemptId, key }); // gec cevap: yok sayilir
    expect(runner.active).toBe(false);
  });

  it('yeni derive onceki denemeyi iptal eder; yabanci attemptId sonucu yok sayilir', async () => {
    const workers: FakeWorker[] = [];
    const runner = new KdfRunner(() => { const w = new FakeWorker(); workers.push(w); return w; });
    const p1 = runner.derive('a', new Uint8Array(16));
    const p2 = runner.derive('b', new Uint8Array(16));
    await expect(p1).rejects.toBeInstanceOf(KdfCancelled);
    expect(workers[0]!.terminated).toBe(true);
    workers[1]!.reply({ type: 'done', attemptId: 'baska-bir-id', key });
    expect(runner.active).toBe(true);
    workers[1]!.reply({ type: 'done', attemptId: workers[1]!.last!.attemptId, key });
    expect(await p2).toEqual(key);
    expect(workers[1]!.terminated).toBe(true); // sonuctan sonra da sonlandirilir
  });

  it('hata kodu ve worker hatasi reddedilir; kisa anahtar kabul edilmez', async () => {
    const mk = () => { const ws: FakeWorker[] = []; return { ws, r: new KdfRunner(() => { const w = new FakeWorker(); ws.push(w); return w; }) }; };
    const a = mk();
    const pa = a.r.derive('x', new Uint8Array(16));
    a.ws[0]!.reply({ type: 'error', attemptId: a.ws[0]!.last!.attemptId, code: 'KDF_FAILED' });
    await expect(pa).rejects.toThrow('KDF_FAILED');
    const b = mk();
    const pb = b.r.derive('x', new Uint8Array(16));
    b.ws[0]!.onerror?.({});
    await expect(pb).rejects.toThrow('KDF_FAILED');
    const c = mk();
    const pc = c.r.derive('x', new Uint8Array(16));
    c.ws[0]!.reply({ type: 'done', attemptId: c.ws[0]!.last!.attemptId, key: new Uint8Array(16) });
    await expect(pc).rejects.toThrow();
  });
});
