import { IDBFactory } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMITS, type Limits, type OsIdleState, SessionManager, type SessionPlatform } from '../../src/core/session';
import type { OpenSession } from '../../src/core/session';
import { TransferService } from '../../src/core/transfer';
import { createVault, openWithDek, type Kdf } from '../../src/vault/crypto';
import { VaultError } from '../../src/vault/errors';
import { parseEnvelope } from '../../src/vault/format';
import { VaultRepository } from '../../src/vault/repository';
import { entry, fastKdf, MASTER, payloadWith } from '../helpers';

/**
 * P01 — F01/F02/F05: session/operation lease ve iptal sınırı regresyonları.
 * Barrier kontrollu: is A sinirda bekletilir, is B (lock/clear) calisir, A birakilir;
 * before/after yan etki sayisi dogrulanir. Bu testler F01/F02/F05 kapatildiktan SONRA gecmeli.
 */

const T0 = 1_800_000_000_000;
const DEK = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const META = { vaultId: '00000000-0000-4000-8000-000000000001', keyEpoch: 1 };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const barrier = () => {
  let release!: () => void;
  const p = new Promise<void>((r) => (release = r));
  return { p, release };
};

interface Hooks {
  now: number;
  rec: unknown;
  os: OsIdleState;
  blocked: boolean;
  osBarrier: Promise<void> | null;
  policyBarrier: Promise<void> | null;
  setDelay: Promise<void> | null;
  counter: number;
}

function hookFake(over: Partial<SessionPlatform> = {}) {
  const st: Hooks = { now: T0, rec: undefined, os: 'active', blocked: false, osBarrier: null, policyBarrier: null, setDelay: null, counter: 0 };
  const p: SessionPlatform = {
    now: () => st.now,
    getSession: async () => st.rec,
    setSession: async (r) => { if (st.setDelay) await st.setDelay; st.rec = structuredClone(r); },
    clearSession: async () => { st.rec = undefined; },
    restrictAccess: async () => undefined,
    osIdleState: async () => { if (st.osBarrier) await st.osBarrier; return st.os; },
    scheduleAlarm: async () => undefined,
    randomHex: (n) => (++st.counter).toString(16).padStart(n * 2, '0'),
    ...over,
  };
  const sm = new SessionManager(p, {
    limits: (async () => ({ ...DEFAULT_LIMITS })) as () => Promise<Limits>,
    policyBlocked: async () => { if (st.policyBarrier) await st.policyBarrier; return st.blocked; },
  });
  return { st, p, sm };
}

async function unlock(sm: SessionManager): Promise<string> {
  await sm.bootstrap();
  const b = sm.beginUnlock('ui-1', 'unlock', META) as { attemptId: string };
  const r = await sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META });
  if (!('epochId' in r)) throw new Error('unlock basarisiz: ' + JSON.stringify(r));
  return r.epochId;
}

describe('F01 guard-lock yarisi (PROD-004, PROD-005)', () => {
  // Kilit baska kaynaktan gelir: gen++ SENKRON olur, lockInner ise guard ile ayni siraya girer.
  // Bu yuzden lock'u await etmeden once barrier'i birak; sonra ikisini de topla.
  it('OS idle sorgusu beklerken gelen kilit: guard anahtar/oturum teslim etmez, LOCKED doner', async () => {
    const { st, sm } = hookFake();
    const epochId = await unlock(sm);
    const b = barrier();
    st.osBarrier = b.p;
    const g = sm.guard({ epochId }); // osIdleState sinirinda askida
    await sleep(10);
    const lockP = sm.lock('MANUAL'); // senkron gen++; lockInner guard'in arkasina siralanir
    b.release(); // guard devame der; FIX: gen degisimini gorup LOCKED doner
    const res = await g;
    await lockP;
    expect(res.ok).toBe(false); // F01: eski kaynakta ok:true + DEK kopyasi donuyordu
    expect(st.rec).toBeUndefined();
    expect((await sm.status()).state).toBe('LOCKED');
  });

  it('politika sorgusu beklerken gelen kilit: guard anahtar teslim etmez', async () => {
    const { st, sm } = hookFake();
    const epochId = await unlock(sm);
    const b = barrier();
    st.policyBarrier = b.p;
    const g = sm.guard({ epochId });
    await sleep(10);
    const lockP = sm.lock('MANUAL');
    b.release();
    const res = await g;
    await lockP;
    expect(res.ok).toBe(false);
    expect(st.rec).toBeUndefined();
  });

  it('bekleyen guard sir donusunden hemen once kilit ise: DEK kopyasi donmez, ikinci guard da LOCKED', async () => {
    const { st, sm } = hookFake();
    const epochId = await unlock(sm);
    const b = barrier();
    st.osBarrier = b.p;
    const g = sm.guard({ epochId });
    await sleep(10);
    const lockP = sm.lock('MANUAL');
    b.release();
    const res = await g;
    await lockP;
    expect(res.ok).toBe(false);
    expect((await sm.guard()).ok).toBe(false);
    expect(st.rec).toBeUndefined();
  });
});

// ---------------------------------------------------------------- F02 (PROD-006, PROD-007)

const FILE_MASTER = 'Dosya Ana Parolasi Sentetik 2027!';
const E1 = entry({ title: 'GizliBaslik', username: 'gizli-kullanici' });
const E2 = entry({ title: 'Ikinci', username: 'ikinci', password: 'IKINCI-PAROLA' });

/** Gercek repo uzerine: secili metodlara gecikme enjekte eden proxy (test double). */
function delayedRepo(inner: VaultRepository, ctl: { readCurrent?: Promise<void>; inspect?: Promise<void>; commit?: Promise<void> }) {
  return new Proxy(inner as unknown as Record<string | symbol, unknown>, {
    get(t, prop) {
      const v = t[prop];
      if (typeof v !== 'function') return v;
      if (prop === 'readCurrent') return async () => { if (ctl.readCurrent) await ctl.readCurrent; return (v as () => Promise<unknown>).call(t); };
      if (prop === 'inspect') return async () => { if (ctl.inspect) await ctl.inspect; return (v as () => Promise<unknown>).call(t); };
      if (prop === 'commit') return async (...a: unknown[]) => { if (ctl.commit) await ctl.commit; return (v as (...x: unknown[]) => Promise<unknown>).apply(t, a); };
      return (v as (...a: unknown[]) => unknown).bind(t);
    },
  }) as unknown as VaultRepository;
}

async function seedVault() {
  const factory = new IDBFactory();
  const repo = await VaultRepository.open(factory);
  const { bytes, dek } = await createVault({ master: MASTER, payload: payloadWith(E1, E2), kdf: fastKdf });
  await repo.commit({ expectedRevision: null, newBytes: bytes, opId: 'init' });
  const h = parseEnvelope(bytes).header;
  const session: OpenSession = { dek, vaultId: h.vaultId, keyEpoch: h.keyEpoch, epochId: 'epoch-1' };
  return { factory, repo, session };
}

const slotsSnapshot = async (repo: VaultRepository) => {
  const s = await repo.rawSlots();
  return {
    current: s.current ? Buffer.from(s.current).toString('base64') : null,
    previous: s.previous ? Buffer.from(s.previous).toString('base64') : null,
    corrupt: s.corrupt ? Buffer.from(s.corrupt).toString('base64') : null,
    corrupt2: s.corrupt2 ? Buffer.from(s.corrupt2).toString('base64') : null,
  };
};

describe('F02 iptal edilmis islem commit edemez (PROD-006, PROD-007, PROD-008)', () => {
  it('rekey crypto okuma asamasinda clear/lock: sifir mutation, LOCKED/CANCELLED, orphane kalmaz', async () => {
    const { repo, session } = await seedVault();
    const ctl: { readCurrent?: Promise<void> } = {};
    const svc = new TransferService({ repo: delayedRepo(repo, ctl), now: () => 1_000_000, exportAllowed: async () => true });
    const b = await svc.rekeyBegin(session);
    if (!b.ok) throw new Error('rekeyBegin');
    const b2 = barrier();
    ctl.readCurrent = b2.p; // rekeyComplete readCurrent sinirinda asilir
    const running = svc.rekeyComplete(session, b.rekeyId, Buffer.from('kekkekkekkekkekkekkekkekkekkek').toString('base64'), 'op-rekey-1');
    await sleep(20);
    const before = await slotsSnapshot(repo);
    svc.clear(); // kilit/UI iptali: henüz commit edilmis bir sey yok
    b2.release();
    const r = await running;
    expect(r.ok).toBe(false); // F02: eski kaynakta ok:true + commit donuyordu
    const after = await slotsSnapshot(repo);
    expect(after).toEqual(before); // sifir mutation
    // orphane pending kalmadi: yeni akis acilabilir
    const b3 = await svc.rekeyBegin(session);
    expect(b3.ok).toBe(true);
  });

  it('replace-import yazim kararinda clear/lock: current/previous degismez, deviceState degismez', async () => {
    const { b64enc, b64decStrict } = await import('../../src/vault/bytes');
    const { repo, session } = await seedVault();
    // 1) Gercek export ile gecerli bir .ivault dosyasi uret
    const plain = new TransferService({ repo, now: () => 1_000_000, exportAllowed: async () => true });
    const eb = await plain.exportBegin(session);
    if (!eb.ok) throw new Error('exportBegin');
    const exp = await plain.exportComplete(session, eb.exportId, b64enc(await fastKdf.derive(FILE_MASTER, b64decStrict(eb.salt))), async () => (await openWithDek((await repo.readCurrent())!.bytes, session.dek)).payload, () => true);
    if (!exp.ok) throw new Error('exportComplete: ' + exp.code);
    const fileB64 = exp.bytes;

    // 2) Delay'li repo uzerinde replace-import baslat; yazim karari oncesindeki inspect'te askida kal
    const ctl: { inspect?: Promise<void> } = {};
    const svc = new TransferService({ repo: delayedRepo(repo, ctl), now: () => 1_000_000, exportAllowed: async () => true });
    const ib = await svc.importBegin(fileB64, 'replace', session);
    if (!ib.ok) throw new Error('importBegin');
    if (!ib.newSalt) throw new Error('newSalt yok');
    const b2 = barrier();
    ctl.inspect = b2.p;
    const running = svc.importComplete({
      importId: ib.importId,
      kekFile: b64enc(await fastKdf.derive(FILE_MASTER, b64decStrict(ib.fileSalt))),
      kekNew: b64enc(await fastKdf.derive('Yeni Ana Parola Sentetik 2028!!', b64decStrict(ib.newSalt))),
      confirmReplace: true,
    }, session, 'op-imp-1');
    await sleep(20);
    const before = await slotsSnapshot(repo);
    svc.clear(); // kilit/UI iptali: henüz commit edilmis bir sey yok
    b2.release();
    const r = await running;
    expect(r.ok).toBe(false); // F02: eski kaynakta ok:true + commit donuyordu
    const after = await slotsSnapshot(repo);
    expect(after).toEqual(before);
    const dev = await repo.readDeviceState();
    expect(dev).toBeNull(); // seed'te device state yok; yeni yazim olmamali
  });
});

// ---------------------------------------------------------------- F05 (PROD-010, PROD-020)

function flakyRepo() {
  const state = { bytes: null as Uint8Array | null, revision: 0, opId: null as string | null };
  let commitDelay: Promise<void> | null = null;
  const repo = {
    inspect: async () => (state.bytes ? { state: 'OK' as const } : { state: 'EMPTY' as const }),
    readCurrent: async () => (state.bytes ? { bytes: state.bytes, revision: state.revision, opId: state.opId } : null),
    commit: async (op: { expectedRevision: number | null; newBytes: Uint8Array; opId: string }) => {
      if (commitDelay) await commitDelay;
      if (op.expectedRevision !== state.revision) throw new VaultError('CONFLICT');
      state.bytes = op.newBytes;
      state.revision += 1;
      state.opId = op.opId;
      return 'COMMITTED' as const;
    },
    setCommitDelay: (p: Promise<void> | null) => { commitDelay = p; },
  };
  return repo as unknown as VaultRepository & { setCommitDelay(p: Promise<void> | null): void };
}

async function seedFlaky(repo: VaultRepository & { setCommitDelay(p: Promise<void> | null): void }) {
  const { bytes, dek } = await createVault({ master: MASTER, payload: payloadWith(E1, E2), kdf: fastKdf });
  await repo.commit({ expectedRevision: 0, newBytes: bytes, opId: 'init' }); // state.revision baslangicta 0
  const h = parseEnvelope(bytes).header;
  return { dek, vaultId: h.vaultId, keyEpoch: h.keyEpoch };
}

describe('F05 tek koordinator / idempotency (PROD-010, PROD-020)', () => {
  it('ayni repo uzerinden iki servis instansinda es zamanli mutation: sessiz veri kaybı yok', async () => {
    const { VaultService } = await import('../../src/vault/service');
    const repo = flakyRepo();
    const sess = await seedFlaky(repo);
    const svcA = new VaultService(repo, fastKdf as Kdf);
    const svcB = new VaultService(repo, fastKdf as Kdf); // F05: worker her deps() cagrisinda yeni instance uretiyordu
    const b = barrier();
    repo.setCommitDelay(b.p);
    const pA = svcA.mutate(sess, (p) => ({ ...p, entries: [...p.entries, entry({ title: 'A' })] }), { opId: 'op-a' });
    const pB = svcB.mutate(sess, (p) => ({ ...p, entries: [...p.entries, entry({ title: 'B' })] }), { opId: 'op-b' });
    await sleep(10); // ikisi de ayni rev okudu, commit sinirinda
    b.release();
    const settled = await Promise.allSettled([pA, pB]);
    const committed = settled.filter((r) => r.status === 'fulfilled' && r.value === 'COMMITTED').length;
    const conflict = settled.filter((r) => r.status === 'rejected' && (r.reason as VaultError).code === 'CONFLICT').length;
    expect(committed + conflict).toBe(2);
    const cur = (await repo.readCurrent())!;
    const u = await openWithDek(cur.bytes, sess.dek);
    const titles = u.payload.entries.map((e) => e.title).sort();
    const bothApplied = titles.includes('A') && titles.includes('B');
    // veri kaybı yok: iki mutation da ya uygulandi ya CONFLICT ile ayikta
    expect(committed >= 1 && (bothApplied || conflict === 1)).toBe(true);
    expect(!(committed === 2 && !bothApplied)).toBe(true); // SSSIZ ezme
  });

  it('opId retry (yanit kaybı, ayni revizyon): ikinci kez uygulanmaz (ALREADY_APPLIED)', async () => {
    // P01: anlik retry. Araya baska mutation girmis retry (PROD-020) P02/DB tarafinda kapanir.
    const { VaultService } = await import('../../src/vault/service');
    const repo = flakyRepo();
    const sess = await seedFlaky(repo);
    const svc = new VaultService(repo, fastKdf as Kdf);
    const add = (t: string) => (p: import('../../src/vault/schema').Payload) => ({ ...p, entries: [...p.entries, entry({ title: t })] });
    expect(await svc.mutate(sess, add('X'), { opId: 'op-x' })).toBe('COMMITTED');
    const retry = await svc.mutate(sess, add('X'), { opId: 'op-x' }); // yanit kaybina karsi retry, ayni revizyon
    expect(retry).toBe('ALREADY_APPLIED');
    const cur = (await repo.readCurrent())!;
    const u = await openWithDek(cur.bytes, sess.dek);
    expect(u.payload.entries.filter((e) => e.title === 'X')).toHaveLength(1);
  });
});

describe('P01 wiring kontratlari (statik)', () => {
  const worker = readFileSync('src/core/worker.ts', 'utf8');

  it('transfer iptali service icine girer: onLock transfer.clear() cagrir ve clear() calisan islemi iptal eder', () => {
    // Kilit aninda bekleyen VE calismakta olan transfer akislari iptal edilmeli (F02)
    expect(worker).toMatch(/transferRef\?\.clear\(\s*\)/);
    const transfer = readFileSync('src/core/transfer.ts', 'utf8');
    // clear() yalniz referans silmek degil, iptal neslini artirir
    const clearFn = /clear\(\): void \{[\s\S]*?\n  \}/.exec(transfer)?.[0] ?? '';
    expect(clearFn).toMatch(/this\.pending = null/);
    expect(clearFn).toMatch(/this\.cancelGen\+\+/);
    // calisan islemler commit karari noktasinda cancelGen karsilar
    expect(transfer).toMatch(/cancelled\(gen\)/);
  });

  it('worker omrunde tek VaultService/DeviceTrustStore; deps() once olusturup cache eder', () => {
    expect(worker.match(/new VaultService\(/g)?.length).toBe(1);
    expect(worker.match(/new DeviceTrustStore\(/g)?.length).toBe(1);
    expect(worker).toMatch(/let\s+depsCache/);
    const depsFn = /const deps = async \(\)[\s\S]*?\n\};/.exec(worker)?.[0] ?? '';
    // deps() her cagrida yeni instance uretemez; ??= ile bir kez olusturup donermeli
    expect(depsFn).toMatch(/depsCache\s*\?\?=/);
    expect(depsFn).toMatch(/return depsCache/);
  });

  it('hassas capture yollari (createEntry/updatePassword) lease guard tasir', () => {
    const i = worker.indexOf('new CaptureCoordinator(');
    const j = worker.indexOf('function classifySender');
    const body = worker.slice(i, j);
    const ce = body.indexOf('createEntry:');
    const up = body.indexOf('updatePassword:');
    expect(ce).toBeGreaterThan(0);
    expect(up).toBeGreaterThan(0);
    expect(body.slice(ce, ce + 220)).toMatch(/guard:/);
    expect(body.slice(up, up + 220)).toMatch(/guard:/);
  });

  it('trust mutasyonlari (site.ts + worker TRUST_REMOVE/RESET) lease ile commit sinirina baglidir', () => {
    const site = readFileSync('src/core/site.ts', 'utf8');
    // site.ts: her trust.update cagrisindan once lease dogrulanmali (ayni fonksiyon goruntusunda)
    const updates = [...site.matchAll(/deps\.trust\.update\(/g)];
    expect(updates.length).toBeGreaterThanOrEqual(3); // trustOrigin, setDefaultAccount, pruneUnpermitted
    for (const m of updates) {
      const before = site.slice(Math.max(0, (m.index ?? 0) - 320), m.index ?? 0);
      expect(before, before.slice(-120)).toMatch(/deps\.lease/);
      expect(before, before.slice(-120)).toMatch(/throw new VaultError\('LOCKED'\)/);
    }
    // worker: TRUST_REMOVE ve RESET_TRUST handler'lari lease parametresi alir
    const removeI = worker.indexOf("case 'UI_TRUST_REMOVE'");
    const resetI = worker.indexOf("case 'UI_RESET_TRUST'");
    expect(removeI).toBeGreaterThan(0);
    expect(resetI).toBeGreaterThan(0);
    expect(worker.slice(removeI, removeI + 700)).toMatch(/async \(s, lease\)/);
    expect(worker.slice(resetI, resetI + 400)).toMatch(/async \(session, lease\)/);
  });
});
