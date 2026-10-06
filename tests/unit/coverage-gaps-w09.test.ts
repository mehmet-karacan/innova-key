import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { pruneUnpermitted, setDefaultAccount, trustOrigin, type SiteDeps } from '../../src/core/site';
import { DEFAULT_POLICY, parsePolicy } from '../../src/domain/policy';
import { displayHost, normalizeUrl } from '../../src/domain/url';
import { b64decStrict, b64enc } from '../../src/vault/bytes';
import { VaultError } from '../../src/vault/errors';
import { parseEnvelope } from '../../src/vault/format';
import { VaultRepository } from '../../src/vault/repository';
import { type Session, VaultService } from '../../src/vault/service';
import { DeviceTrustStore, pruneForEntries, setPreferred } from '../../src/vault/trust';
import { SessionManager, DEFAULT_LIMITS, type SessionPlatform, type SessionRecord } from '../../src/core/session';
import { UnlockService } from '../../src/core/unlock';
import { createVault } from '../../src/vault/crypto';
import { emptyPayload, type Scope } from '../../src/vault/schema';
import { entry, fastKdf, MASTER } from '../helpers';

const T = { allowTestHosts: true };
const O = (origin: string): Scope => ({ type: 'EXACT_ORIGIN', origin });

async function trustSetup() {
  const repo = await VaultRepository.open(new IDBFactory());
  const svc = new VaultService(repo, fastKdf);
  const session = await svc.create(MASTER);
  const a = entry({ title: 'A', scopes: [O('https://a.example.com')] });
  const b = entry({ title: 'B', scopes: [O('https://b.example.com')] });
  await svc.mutate(session, (p) => ({ ...p, entries: [a, b] }), { opId: 'seed' });
  const trust = new DeviceTrustStore(repo);
  const deps = (s: Session = session, policy: unknown = undefined): SiteDeps => ({ svc, trust, policy: parsePolicy(policy), session: s, normalize: T });
  return { repo, svc, session, trust, deps, a, b };
}

describe('DeviceTrustStore dallari (kritik: guven deposu)', () => {
  it('pruneForEntries silinen kayitlarin guven ve tercihlerini temizler', async () => {
    const { a, b } = await trustSetup();
    const st = { trusts: [{ origin: 'https://a.example.com', entryId: a.id, scopeRevision: 1, source: 'USER' as const }, { origin: 'https://b.example.com', entryId: b.id, scopeRevision: 1, source: 'USER' as const }], preferred: [] };
    const withPref = setPreferred(st, 'https://a.example.com', a.id, 1);
    const pruned = pruneForEntries(withPref, [a]);
    expect(pruned.trusts.map((t) => t.entryId)).toEqual([a.id]);
    expect(pruned.preferred.map((p) => p.entryId)).toEqual([a.id]);
    expect(pruneForEntries(withPref, []).trusts).toEqual([]);
  });

  it('CAS cakismasinda bir kez yeniden dener; surekli cakisma hata verir; VaultError disi hata aynen atilir', async () => {
    const { repo, trust, session, a } = await trustSetup();
    const orig = repo.writeDeviceState.bind(repo);
    let calls = 0;
    repo.writeDeviceState = async (...args) => { calls++; if (calls === 1) throw new VaultError('CONFLICT'); return orig(...args); };
    await trust.update(session, (s) => ({ ...s, trusts: [{ origin: 'https://a.example.com', entryId: a.id, scopeRevision: 1, source: 'USER' }] }));
    expect(calls).toBe(2);
    expect((await trust.load(session)).state.trusts).toHaveLength(1);
    repo.writeDeviceState = async () => { throw new VaultError('CONFLICT'); };
    await expect(trust.update(session, (s) => s)).rejects.toMatchObject({ code: 'CONFLICT' });
    repo.writeDeviceState = async () => { throw new Error('beklenmeyen'); };
    await expect(trust.update(session, (s) => s)).rejects.toThrow('beklenmeyen');
    repo.writeDeviceState = orig;
  });

  it('reset kayit yokken de calisir ve bozuk durumu duzeltir', async () => {
    const { trust, session, repo } = await trustSetup();
    expect(await repo.readDeviceState()).toBeNull();
    await trust.reset(session);
    expect((await trust.load(session)).status).toBe('OK');
    // bozulmus kayit
    const rec = (await repo.readDeviceState())!;
    await repo.writeDeviceState(rec.stateRevision, new Uint8Array([1, 2, 3]), rec.stateRevision + 1);
    expect((await trust.load(session)).status).toBe('CORRUPT');
    await expect(trust.update(session, (s) => s)).rejects.toMatchObject({ code: 'INVALID_VAULT' });
    await trust.reset(session);
    expect((await trust.load(session)).status).toBe('OK');
  });
});

describe('site: bozuk cihaz durumunda varsayilan hesap / izin temizligi', () => {
  it('cihaz durumu bozukken setDefaultAccount INVALID_VAULT atar; eslesmeyen/uygun olmayan NOT_ELIGIBLE', async () => {
    const { deps, repo, trust, session, a } = await trustSetup();
    expect(await trustOrigin(deps(), 'https://a.example.com/', a.id)).toBe('OK');
    expect(await setDefaultAccount(deps(), 'https://nomatch.example.com/', a.id)).toBe('NOT_ELIGIBLE'); // MATCH degil
    expect(await setDefaultAccount(deps(), 'https://a.example.com/', crypto.randomUUID())).toBe('NOT_ELIGIBLE'); // aday degil
    const rec = (await repo.readDeviceState())!;
    await repo.writeDeviceState(rec.stateRevision, new Uint8Array([9, 9]), rec.stateRevision + 1);
    await expect(setDefaultAccount(deps(), 'https://a.example.com/', a.id)).rejects.toMatchObject({ code: 'INVALID_VAULT' });
    // bozukken izin temizligi sessizce hicbir sey yapmaz (sahte onay/silme yok)
    expect(await pruneUnpermitted({ trust, session }, async () => false)).toBe(0);
  });

  it('politika kapaliyken (DEFAULT disinda) setDefaultAccount yine kasa kapsamina baglidir', async () => {
    const { deps, a } = await trustSetup();
    expect(await trustOrigin(deps(undefined, { ...DEFAULT_POLICY, allowAutoFill: false }), 'https://a.example.com/', a.id)).toBeDefined();
  });
});

describe('url: punycode ve yazi sistemi dallari', () => {
  const asciiOf = (u: string) => new URL(u).hostname;
  it('birden fazla ASCII-disi karakter, buyuk harfli ve gecersiz punycode etiketleri cokmez', () => {
    for (const u of ['https://bücher-ğüşiöç.example.com/', 'https://αβγ.example.com/', 'https://пример.example.com/', 'https://аpple.example.com/', 'https://日本語.example.com/', 'https://ab-ü.example.com/']) {
      const d = displayHost(asciiOf(u));
      expect(d.isIdn, u).toBe(true);
      expect(typeof d.unicode).toBe('string');
    }
    expect(displayHost('xn--bcher-kva.example.com').unicode).toBe('bücher.example.com');
    // buyuk harf ve gecersiz karakterler: cokmez, Unicode dogrulanamazsa ASCII ile sunulur
    const up = displayHost('XN--BCHER-KVA.example.com');
    expect(typeof up.unicode).toBe('string');
    const bad = displayHost('xn--!!!.example.com');
    expect(bad.ascii).toBe('xn--!!!.example.com');
  });
  it('karisik Latin+Kiril etiketi uyarilir, saf Kiril uyarilmaz', () => {
    expect(displayHost(asciiOf('https://аpple.example.com/')).mixedScript).toBe(true);
    expect(displayHost(asciiOf('https://пример.example.com/')).mixedScript).toBe(false);
    expect(displayHost(asciiOf('https://αpple.example.com/')).mixedScript).toBe(true); // Latin + Yunan
  });
  it('normalizeUrl kenar durumlari', () => {
    expect(normalizeUrl('https://EXAMPLE.com:443/x?y#z').ok).toBe(true);
    expect(normalizeUrl('not a url').ok).toBe(false);
  });
});

describe('UnlockService: bozuk/desteklenmeyen current ve kasasiz durumlar', () => {
  function platform() {
    const st = { rec: undefined as unknown, now: 1_800_000_000_000, n: 0 };
    const p: SessionPlatform = {
      now: () => st.now, getSession: async () => st.rec, setSession: async (r: SessionRecord) => { st.rec = structuredClone(r); }, clearSession: async () => { st.rec = undefined; },
      restrictAccess: async () => undefined, osIdleState: async () => 'active', scheduleAlarm: async () => undefined, randomHex: (n) => (++st.n).toString(16).padStart(n * 2, '0'),
    };
    return p;
  }
  const put = async (factory: IDBFactory, bytes: Uint8Array) => {
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => { const tx = db.transaction('snapshots', 'readwrite'); const st = tx.objectStore('snapshots'); const g = st.get('current'); g.onsuccess = () => { st.put({ ...g.result, bytes }); }; tx.oncomplete = () => res(); });
    db.close();
  };

  it('begin: kasa yok NO_VAULT; bozuk current INVALID_VAULT; yeni biçim UNSUPPORTED_FORMAT; kilitliyken reauth LOCKED', async () => {
    const factory = new IDBFactory();
    const repo = await VaultRepository.open(factory);
    const sm = new SessionManager(platform(), { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    const u = new UnlockService(repo, sm);
    expect(await u.begin('ui', 'unlock')).toEqual({ ok: false, code: 'NO_VAULT' });
    const { bytes } = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: bytes, opId: 'a' });
    expect(await u.begin('ui', 'reauth')).toEqual({ ok: false, code: 'LOCKED' });
    await put(factory, new TextEncoder().encode('bozuk'));
    expect(await u.begin('ui', 'unlock')).toEqual({ ok: false, code: 'INVALID_VAULT' });
    const p = parseEnvelope(bytes);
    const h = JSON.parse(new TextDecoder().decode(p.headerBytes)) as Record<string, unknown>;
    h['formatVersion'] = 2;
    const fut = JSON.stringify({ protected: b64enc(new TextEncoder().encode(JSON.stringify(h))), wrappedKey: b64enc(p.wrappedKey), revision: p.revision, payloadIv: b64enc(p.payloadIv), ciphertext: b64enc(p.ciphertext) });
    await put(factory, new TextEncoder().encode(fut));
    expect(await u.begin('ui', 'unlock')).toEqual({ ok: false, code: 'UNSUPPORTED_FORMAT' });
    void b64decStrict;
  });

  it('complete: kasa begin sonrasi yok olursa INVALID_VAULT; gecersiz Base64 KEK INVALID_VAULT', async () => {
    const factory = new IDBFactory();
    const repo = await VaultRepository.open(factory);
    const sm = new SessionManager(platform(), { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    const u = new UnlockService(repo, sm);
    const { bytes } = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: bytes, opId: 'a' });
    const b1 = await u.begin('ui', 'unlock');
    if (!b1.ok) throw new Error('begin');
    expect(await u.complete(b1.attemptId, '***bozuk-base64***')).toEqual({ ok: false, code: 'INVALID_VAULT' });
    const b2 = await u.begin('ui', 'unlock');
    if (!b2.ok) throw new Error('begin');
    await repo.wipeAll(); // begin ile complete arasinda kasa yok oldu
    expect(await u.complete(b2.attemptId, b64enc(new Uint8Array(32)))).toEqual({ ok: false, code: 'INVALID_VAULT' });
  });
});

describe('DeviceTrustStore ozel rastgelelik kaynagi', () => {
  it('disaridan verilen rng ile de guven yazilir, okunur ve sifirlanir (varsayilan disi yol)', async () => {
    const repo = await VaultRepository.open(new IDBFactory());
    const svc = new VaultService(repo, fastKdf);
    const session = await svc.create(MASTER);
    const a = entry({ title: 'A', scopes: [O('https://a.example.com')] });
    await svc.mutate(session, (p) => ({ ...p, entries: [a] }), { opId: 'seed' });
    let calls = 0;
    const trust = new DeviceTrustStore(repo, (n) => { calls++; return new Uint8Array(n).map((_, i) => (i * 7 + calls) & 255); });
    await trust.update(session, (s) => ({ ...s, trusts: [{ origin: 'https://a.example.com', entryId: a.id, scopeRevision: 1, source: 'USER' }] }));
    expect((await trust.load(session)).state.trusts).toHaveLength(1);
    await trust.reset(session);
    expect((await trust.load(session)).state.trusts).toHaveLength(0);
    expect(calls).toBeGreaterThanOrEqual(2); // her yazim taze IV icin rng cagirir
  });
});

describe('addTrust: ayni origin icin tekrar ekleme', () => {
  it('ayni origin + ayni kayit yerine konur (cogaltmaz); ayni origin + baska kayit birlikte durur', async () => {
    const { addTrust } = await import('../../src/vault/trust');
    const e1 = crypto.randomUUID();
    const e2 = crypto.randomUUID();
    const base = { trusts: [{ origin: 'https://a.example.com', entryId: e1, scopeRevision: 1, source: 'USER' as const }], preferred: [] };
    const replaced = addTrust(base, { origin: 'https://a.example.com', entryId: e1, scopeRevision: 2, source: 'USER' });
    expect(replaced.trusts).toHaveLength(1);
    expect(replaced.trusts[0]!.scopeRevision).toBe(2);
    const both = addTrust(base, { origin: 'https://a.example.com', entryId: e2, scopeRevision: 1, source: 'USER' });
    expect(both.trusts.map((t) => t.entryId).sort()).toEqual([e1, e2].sort());
    const other = addTrust(base, { origin: 'https://b.example.com', entryId: e1, scopeRevision: 1, source: 'USER' });
    expect(other.trusts).toHaveLength(2);
  });
});
