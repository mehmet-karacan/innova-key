import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasHostPermission, reconcileContentScripts } from '../../src/core/permissions-chrome';
import { pruneUnpermitted, resolveSite, setDefaultAccount, trustOrigin, type SiteDeps } from '../../src/core/site';
import { CORPORATE_PATTERN, desiredRegistrations, diffRegistrations, findBroadGrants, isSafePattern, scriptIdFor } from '../../src/domain/permissions';
import { DEFAULT_POLICY, parsePolicy } from '../../src/domain/policy';
import { utf8 } from '../../src/vault/bytes';
import { VaultRepository } from '../../src/vault/repository';
import { type Session, VaultService } from '../../src/vault/service';
import { DeviceTrustStore } from '../../src/vault/trust';
import type { Entry, Scope } from '../../src/vault/schema';
import { bytesContain, entry, fastKdf, MASTER } from '../helpers';

const T = { allowTestHosts: true };
const O = (origin: string): Scope => ({ type: 'EXACT_ORIGIN', origin });
const CORP: Scope = { type: 'CORPORATE_INNOVA' };
const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string }) => e.code ?? 'THROWN');

async function setup(entries: Entry[], policyRaw?: unknown) {
  const repo = await VaultRepository.open(new IDBFactory());
  const svc = new VaultService(repo, fastKdf);
  const session = await svc.create(MASTER);
  await svc.mutate(session, (p) => ({ ...p, entries }), { opId: 'seed' });
  const trust = new DeviceTrustStore(repo);
  const deps = (s: Session = session): SiteDeps => ({ svc, trust, policy: parsePolicy(policyRaw), session: s, normalize: T });
  return { repo, svc, session, trust, deps };
}

afterEach(() => vi.unstubAllGlobals());

describe('A069 ilk corporate origin: oneri -> guven -> tekrar ziyarette otomatik', () => {
  it('guven verilmeden FILL yok; guvenden sonra yalniz o origin FILL', async () => {
    const corp = entry({ title: 'ortak', scopes: [CORP] });
    const { deps } = await setup([corp]);
    const v1 = await resolveSite(deps(), 'https://jenkins.innova.com.tr/');
    expect(v1.result.kind === 'MATCH' && v1.result.auto).toEqual({ decision: 'NEEDS_TRUST', entryId: corp.id });
    expect(await trustOrigin(deps(), 'https://jenkins.innova.com.tr/giris', corp.id)).toBe('OK');
    const v2 = await resolveSite(deps(), 'https://jenkins.innova.com.tr/baska');
    expect(v2.result.kind === 'MATCH' && v2.result.auto).toEqual({ decision: 'FILL', entryId: corp.id, via: 'USER_TRUST' });
    const v3 = await resolveSite(deps(), 'https://jira.innova.com.tr/');
    expect(v3.result.kind === 'MATCH' && v3.result.auto.decision).toBe('NEEDS_TRUST');
  });

  it('uygun olmayan kayda guven yazilmaz (scope disi, vetolu, olmayan id)', async () => {
    const other = entry({ title: 'baska', scopes: [O('https://x.example.com')] });
    const vetoed = entry({ title: 'veto', scopes: [O('https://v.example.com')], autoFillEnabled: false });
    const { deps, repo } = await setup([other, vetoed]);
    expect(await trustOrigin(deps(), 'https://v.example.com/', other.id)).toBe('NOT_ELIGIBLE');
    expect(await trustOrigin(deps(), 'https://v.example.com/', vetoed.id)).toBe('NOT_ELIGIBLE');
    expect(await trustOrigin(deps(), 'https://v.example.com/', crypto.randomUUID())).toBe('NOT_ELIGIBLE');
    expect(await trustOrigin(deps(), 'http://v.example.com/', other.id)).toBe('NOT_ELIGIBLE'); // desteklenmeyen
    expect(await repo.readDeviceState()).toBeNull(); // hicbir yazim olmadi
  });

  it('cok hesap: acik varsayilan sonrasi FILL, kapsam degisince tekrar secim', async () => {
    const a = entry({ title: 'A', scopes: [O('https://app.example.com')] });
    const b = entry({ title: 'B', scopes: [O('https://app.example.com')] });
    const { deps, svc, session } = await setup([a, b]);
    const url = 'https://app.example.com/';
    expect((await resolveSite(deps(), url)).result).toMatchObject({ auto: { decision: 'AMBIGUOUS' } });
    await trustOrigin(deps(), url, b.id);
    expect((await resolveSite(deps(), url)).result).toMatchObject({ auto: { decision: 'AMBIGUOUS' } }); // guven var ama secim yok
    expect(await setDefaultAccount(deps(), url, b.id)).toBe('OK');
    expect((await resolveSite(deps(), url)).result).toMatchObject({ auto: { decision: 'FILL', entryId: b.id } });
    await svc.mutate(session, (p) => ({ ...p, entries: p.entries.map((e) => (e.id === b.id ? { ...e, scopeRevision: e.scopeRevision + 1 } : e)) }), { opId: 'rev' });
    expect((await resolveSite(deps(), url)).result).toMatchObject({ auto: { decision: 'AMBIGUOUS' } });
  });
});

describe('A039 cihaz durumu bozuk', () => {
  it('otomatik doldurma kapanir (policy onayi dahil), kasa sagdir, sahte onay yok; acik sifirlama duzeltir', async () => {
    const e = entry({ title: 'hesap', scopes: [O('https://app.example.com')] });
    const { deps, repo, session, trust } = await setup([e], { approvedAutoFillOrigins: ['https://app.example.com'] });
    await repo.writeDeviceState(null, utf8('bozuk-cihaz-durumu'), 1);

    const v = await resolveSite(deps(), 'https://app.example.com/');
    expect(v.deviceStatus).toBe('CORRUPT');
    expect(v.autoFillDisabled).toBe(true);
    expect(v.result).toMatchObject({ kind: 'MATCH', auto: { decision: 'DISABLED', reason: 'GLOBAL' } }); // policy onayi bile FILL yapmaz
    expect(v.result.kind === 'MATCH' && v.result.manualCandidates).toHaveLength(1); // kasa parolalari kaybolmadi
    expect(await code(trustOrigin(deps(), 'https://app.example.com/', e.id))).toBe('INVALID_VAULT'); // sessizce ustune yazmaz
    expect((await repo.readDeviceState())!.stateRevision).toBe(1);

    await trust.reset(session);
    const v2 = await resolveSite(deps(), 'https://app.example.com/');
    expect(v2.deviceStatus).toBe('OK');
    expect(v2.result).toMatchObject({ auto: { decision: 'FILL', via: 'POLICY_APPROVED' } });
  });

  it('rekey/keyEpoch degisimi eski cihaz durumunu cozulemez (CORRUPT) yapar; DEK yanlissa da', async () => {
    const e = entry({ title: 'h', scopes: [O('https://app.example.com')] });
    const { deps, session, trust } = await setup([e]);
    await trustOrigin(deps(), 'https://app.example.com/', e.id);
    expect((await trust.load(session)).status).toBe('OK');
    expect((await trust.load({ ...session, keyEpoch: session.keyEpoch + 1 })).status).toBe('CORRUPT');
    expect((await trust.load({ ...session, dek: new Uint8Array(32).fill(1) })).status).toBe('CORRUPT');
  });
});

describe('guven deposu', () => {
  it('eszamanli guncellemeler kayipsiz uygulanir; plaintext origin/entryId kalici degil', async () => {
    const es = Array.from({ length: 6 }, (_, i) => entry({ title: `e${i}`, scopes: [O(`https://s${i}.gizli-alan.example.com`)] }));
    const { deps, repo } = await setup(es);
    await Promise.all(es.map((e, i) => trustOrigin(deps(), `https://s${i}.gizli-alan.example.com/`, e.id)));
    const view = await resolveSite(deps(), 'https://s3.gizli-alan.example.com/');
    expect(view.result).toMatchObject({ auto: { decision: 'FILL' } });
    for (const d of await repo.dumpAllBytes()) {
      expect(bytesContain(d, utf8('gizli-alan'))).toBe(false);
      expect(bytesContain(d, utf8(es[0]!.id))).toBe(false);
    }
  });
});

describe('policy kapisi', () => {
  it('kill switch: kasa okunmaz, eslesme yok, autoFillDisabled', async () => {
    const e = entry({ scopes: [O('https://app.example.com')] });
    const { deps } = await setup([e], { disabled: true });
    expect(await resolveSite(deps(), 'https://app.example.com/')).toMatchObject({ result: { kind: 'POLICY_BLOCKED' }, autoFillDisabled: true });
  });
  it('bozuk politika fail-closed', async () => {
    const e = entry({ scopes: [O('https://app.example.com')] });
    const { deps } = await setup([e], { approvedAutoFillOrigins: ['https://*.example.com'] });
    expect((await resolveSite(deps(), 'https://app.example.com/')).result.kind).toBe('POLICY_BLOCKED');
    expect(DEFAULT_POLICY.disabled).toBe(false);
  });
});

describe('A074 izin geri verme eski guveni canlandirmaz', () => {
  it('izni kalkan origin\'in guveni silinir; yeniden grant sonrasi NEEDS_TRUST', async () => {
    const a = entry({ title: 'a', scopes: [O('https://a.example.com')] });
    const b = entry({ title: 'b', scopes: [O('https://b.example.com')] });
    const { deps, session, trust } = await setup([a, b]);
    await trustOrigin(deps(), 'https://a.example.com/', a.id);
    await trustOrigin(deps(), 'https://b.example.com/', b.id);
    const granted = new Set(['https://b.example.com']); // a icin izin kaldirildi
    expect(await pruneUnpermitted({ trust, session }, async (o) => granted.has(o))).toBe(1);
    granted.add('https://a.example.com'); // izin geri verildi
    expect((await resolveSite(deps(), 'https://a.example.com/')).result).toMatchObject({ auto: { decision: 'NEEDS_TRUST' } });
    expect((await resolveSite(deps(), 'https://b.example.com/')).result).toMatchObject({ auto: { decision: 'FILL' } });
  });
});

// ---- A071/A072/A073: izin deseni ve dinamik script kayitlari ----
describe('dinamik kayit mantigi (saf)', () => {
  it('yalniz tam tek host ve kurumsal desen kayit uretir; joker/genis desenler yok sayilir ve uyari olur', () => {
    const granted = [CORPORATE_PATTERN, 'https://a.example.com/*', 'https://*/*', '<all_urls>', 'https://*.example.com/*', 'http://b.example.com/*', 'https://c.example.com/yol/*', 'https://a.example.com/*'];
    const d = desiredRegistrations(granted);
    expect(d.map((x) => x.matches[0]).sort()).toEqual([CORPORATE_PATTERN, 'https://a.example.com/*'].sort());
    expect(findBroadGrants(granted).sort()).toEqual(['<all_urls>', 'https://*.example.com/*', 'https://*/*'].sort());
    expect(isSafePattern('https://*/*')).toBe(false);
    expect(d.every((x) => x.world === 'ISOLATED' && x.allFrames === false && x.js[0] === 'content.js')).toBe(true);
  });

  it('idempotent: ikinci uzlastirma bos; izin kalkinca kayit kalkar; yabanci kayitlara dokunulmaz', () => {
    const want = desiredRegistrations([CORPORATE_PATTERN, 'https://a.example.com/*']);
    expect(diffRegistrations(want, [])).toEqual({ register: want, unregister: [] });
    const reg = want.map((w) => ({ id: w.id, matches: w.matches }));
    expect(diffRegistrations(want, reg)).toEqual({ register: [], unregister: [] });
    const after = desiredRegistrations([CORPORATE_PATTERN]);
    const d = diffRegistrations(after, reg);
    expect(d.register).toEqual([]);
    expect(d.unregister).toEqual([scriptIdFor('https://a.example.com/*')]);
    expect(diffRegistrations(after, [...reg, { id: 'baska-eklenti-parcasi', matches: ['https://x/*'] }]).unregister).not.toContain('baska-eklenti-parcasi');
    // ayni id farkli matches => yeniden kayit
    const drift = diffRegistrations(want, [{ id: want[0]!.id, matches: ['https://baska/*'] }]);
    expect(drift.unregister).toContain(want[0]!.id);
    expect(drift.register.map((r) => r.id)).toContain(want[0]!.id);
  });
});

describe('chrome adaptoru (sahte API)', () => {
  function stubChrome(initial: string[]) {
    const state = { origins: [...initial], scripts: [] as Array<{ id: string; matches?: string[] }> };
    const reg = vi.fn(async (list: Array<{ id: string; matches: string[] }>) => { state.scripts.push(...list); });
    const unreg = vi.fn(async ({ ids }: { ids: string[] }) => { state.scripts = state.scripts.filter((s) => !ids.includes(s.id)); });
    vi.stubGlobal('chrome', {
      permissions: {
        getAll: async () => ({ origins: state.origins }),
        contains: async ({ origins }: { origins: string[] }) => origins.every((o) => state.origins.includes(o) || (o.endsWith('.innova.com.tr/*') && state.origins.includes(CORPORATE_PATTERN))),
      },
      scripting: { getRegisteredContentScripts: async () => state.scripts, registerContentScripts: reg, unregisterContentScripts: unreg },
    });
    return { state, reg, unreg };
  }

  it('A073: izin iptalinde dinamik kayit kaldirilir; tekrar cagri duplicate uretmez', async () => {
    const { state, reg, unreg } = stubChrome([CORPORATE_PATTERN, 'https://a.example.com/*']);
    expect(await reconcileContentScripts()).toEqual({ registered: 2, unregistered: 0 });
    expect(await reconcileContentScripts()).toEqual({ registered: 0, unregistered: 0 });
    expect(reg).toHaveBeenCalledTimes(1);
    state.origins = [CORPORATE_PATTERN]; // kullanici izni kaldirdi
    expect(await reconcileContentScripts()).toEqual({ registered: 0, unregistered: 1 });
    expect(unreg).toHaveBeenCalledTimes(1);
    expect(state.scripts).toHaveLength(1);
  });

  it('A073: stale icerik betigi mesaji guncel izin kontrolunden gecemez', async () => {
    const { state } = stubChrome([CORPORATE_PATTERN, 'https://a.example.com/*']);
    expect(await hasHostPermission('https://a.example.com/x')).toBe(true);
    state.origins = [CORPORATE_PATTERN];
    expect(await hasHostPermission('https://a.example.com/x')).toBe(false);
    expect(await hasHostPermission('https://jira.innova.com.tr/')).toBe(true);
  });

  it('desteklenmeyen URL\'ler icin API\'ye hic sorulmaz (false)', async () => {
    stubChrome([]);
    for (const u of ['http://a.example.com/', 'about:blank', 'https://127.0.0.1/', 'https://*.example.com/', 'blob:https://a.example.com/x']) expect(await hasHostPermission(u)).toBe(false);
  });
});
