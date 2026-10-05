import { describe, expect, it } from 'vitest';
import { matchSite, type MatchContext } from '../../src/domain/matcher';
import { DEFAULT_POLICY, type Policy } from '../../src/domain/policy';
import type { DeviceState } from '../../src/vault/deviceState';
import type { Entry, Scope } from '../../src/vault/schema';
import { entry } from '../helpers';

const T = { allowTestHosts: true };
const empty: DeviceState = { trusts: [], preferred: [] };
const E = (title: string, scopes: Scope[], over: Partial<Entry> = {}): Entry => entry({ title, scopes, ...over });
const ctx = (entries: Entry[], over: Omit<Partial<MatchContext>, 'policy'> & { policy?: Partial<Policy> } = {}): MatchContext => ({
  entries, device: empty, globalAutoFill: true, normalize: T, ...over,
  policy: { ...DEFAULT_POLICY, ...(over.policy ?? {}) },
});
const CORP: Scope = { type: 'CORPORATE_INNOVA' };
const O = (origin: string, usernameOverride?: string): Scope => ({ type: 'EXACT_ORIGIN', origin, ...(usernameOverride === undefined ? {} : { usernameOverride }) });
const P = (origin: string, pathname: string): Scope => ({ type: 'EXACT_PATH', origin, pathname });
const trust = (origin: string, e: Entry, source: 'USER' | 'POLICY' = 'USER'): DeviceState['trusts'][number] => ({ origin, entryId: e.id, scopeRevision: e.scopeRevision, source });

function auto(url: string, c: MatchContext) {
  const r = matchSite(url, c);
  if (r.kind !== 'MATCH') throw new Error(`MATCH degil: ${r.kind}`);
  return r.auto;
}

describe('A057/A069 kurumsal kesif ve ilk guven', () => {
  const corp = E('ortak', [CORP]);
  it('kok ve gercek alt alan kaydi bulur; kesif tek basina otomatik doldurmaz (NEEDS_TRUST)', () => {
    for (const u of ['https://innova.com.tr/', 'https://jira.innova.com.tr/', 'https://x.y.innova.com.tr/a']) {
      const r = matchSite(u, ctx([corp]));
      expect(r.kind, u).toBe('MATCH');
      expect(auto(u, ctx([corp])), u).toEqual({ decision: 'NEEDS_TRUST', entryId: corp.id });
    }
  });

  it('yeni subdomain: hesap onerilir, guvenden sonra tekrar ziyarette FILL; diger subdomain hala guvensiz', () => {
    const c1 = ctx([corp], { device: { trusts: [trust('https://jenkins.innova.com.tr', corp)], preferred: [] } });
    expect(auto('https://jenkins.innova.com.tr/', c1)).toEqual({ decision: 'FILL', entryId: corp.id, via: 'USER_TRUST' });
    expect(auto('https://jira.innova.com.tr/', c1)).toEqual({ decision: 'NEEDS_TRUST', entryId: corp.id });
  });

  it('sahte suffix / userinfo / http / farkli port kurumsal kayitla eslesmez (A058-A061)', () => {
    for (const u of ['https://evilinnova.com.tr/', 'https://innova.com.tr.evil.test/', 'https://innova.com.tr@evil.test/', 'http://jira.innova.com.tr/', 'https://jira.innova.com.tr:8443/']) {
      expect(['NO_MATCH', 'UNSUPPORTED'], u).toContain(matchSite(u, ctx([corp])).kind);
    }
  });
});

describe('A062 dis site tamligi', () => {
  const e = E('hesap', [O('https://accounts.example.com')]);
  it('www/apex/baska subdomain/ust domain eslesmez; query ve fragment onemsiz', () => {
    for (const u of ['https://other.example.com/', 'https://example.com/', 'https://www.accounts.example.com/', 'https://accounts.example.com.evil.test/', 'https://accounts.example.com:8443/']) {
      expect(matchSite(u, ctx([e])).kind, u).toBe('NO_MATCH');
    }
    expect(matchSite('https://accounts.example.com/giris?x=1#y', ctx([e])).kind).toBe('MATCH');
  });

  it('EXACT_PATH yalniz birebir pathname; query/fragment kural parcasi degil', () => {
    const p = E('yol', [P('https://app.example.com', '/login')]);
    expect(matchSite('https://app.example.com/login?next=/x#f', ctx([p])).kind).toBe('MATCH');
    for (const u of ['https://app.example.com/login/', 'https://app.example.com/Login', 'https://app.example.com/', 'https://app.example.com/login/x']) {
      expect(matchSite(u, ctx([p])).kind, u).toBe('NO_MATCH');
    }
  });
});

describe('A061 port', () => {
  it('port ayri origin: 8443 kurali yalniz 8443; kurumsal kayit 8443 icin eslesmez', () => {
    const e8 = E('p8443', [O('https://app.example.com:8443')]);
    expect(matchSite('https://app.example.com:8443/', ctx([e8])).kind).toBe('MATCH');
    expect(matchSite('https://app.example.com/', ctx([e8])).kind).toBe('NO_MATCH');
    const corp = E('c', [CORP]);
    expect(matchSite('https://jira.innova.com.tr:8443/', ctx([corp])).kind).toBe('NO_MATCH');
    expect(matchSite('https://jira.innova.com.tr:443/', ctx([corp])).kind).toBe('MATCH');
  });
});

describe('A065 ozgullak ve genele dusmeme', () => {
  const corp = E('kurumsal', [CORP]);
  const org = E('jira-ozel', [O('https://jira.innova.com.tr')]);
  const path = E('jira-giris', [P('https://jira.innova.com.tr', '/login')]);

  it('EXACT_PATH > EXACT_ORIGIN > CORPORATE', () => {
    const c = ctx([corp, org, path]);
    const r1 = matchSite('https://jira.innova.com.tr/login', c);
    expect(r1.kind === 'MATCH' && r1.tier).toBe('EXACT_PATH');
    expect(r1.kind === 'MATCH' && r1.candidates.map((x) => x.entryId)).toEqual([path.id]);
    const r2 = matchSite('https://jira.innova.com.tr/baska', c);
    expect(r2.kind === 'MATCH' && r2.tier).toBe('EXACT_ORIGIN');
    const r3 = matchSite('https://wiki.innova.com.tr/', c);
    expect(r3.kind === 'MATCH' && r3.tier).toBe('CORPORATE_INNOVA');
  });

  it('ozel kayit devre disiysa genel kurumsal hesaba SESSIZCE dusulmez', () => {
    const veto = { ...org, autoFillEnabled: false };
    const c = ctx([corp, veto], { device: { trusts: [trust('https://jira.innova.com.tr', corp), trust('https://jira.innova.com.tr', veto)], preferred: [] } });
    expect(auto('https://jira.innova.com.tr/', c)).toEqual({ decision: 'ENTRY_VETO', entryId: veto.id });
    // manuel listede genel hesap yine gorunur (kullanici bilincli secer)
    const r = matchSite('https://jira.innova.com.tr/', c);
    expect(r.kind === 'MATCH' && r.manualCandidates.map((x) => x.entryId)).toEqual([veto.id, corp.id]);
  });
});

describe('A066 deny onceligi', () => {
  const e = E('hesap', [O('https://app.example.com')]);
  const trusted = { trusts: [trust('https://app.example.com', e)], preferred: [] };

  it('blockedOrigins daha spesifik kayit ve cihaz guvenini asar (otomatik + manuel)', () => {
    const r = matchSite('https://app.example.com/', ctx([e], { device: trusted, policy: { blockedOrigins: ['https://app.example.com'] } }));
    expect(r.kind).toBe('DENIED_ORIGIN');
  });
  it('policy.disabled kill switch', () => {
    expect(matchSite('https://app.example.com/', ctx([e], { device: trusted, policy: { disabled: true } }))).toEqual({ kind: 'POLICY_BLOCKED', reason: 'DISABLED' });
  });
  it('allowExternalSites=false: dis site kapali, kurumsal acik', () => {
    const corp = E('c', [CORP]);
    const c = ctx([e, corp], { policy: { allowExternalSites: false } });
    expect(matchSite('https://app.example.com/', c)).toEqual({ kind: 'POLICY_BLOCKED', reason: 'EXTERNAL_SITES' });
    expect(matchSite('https://jira.innova.com.tr/', c).kind).toBe('MATCH');
  });
  it('allowAutoFill=false veya global kapali: otomatik yok, manuel adaylar var', () => {
    const a = matchSite('https://app.example.com/', ctx([e], { device: trusted, policy: { allowAutoFill: false } }));
    expect(a.kind === 'MATCH' && a.auto).toEqual({ decision: 'DISABLED', reason: 'POLICY' });
    expect(a.kind === 'MATCH' && a.manualCandidates.length).toBe(1);
    const g = matchSite('https://app.example.com/', ctx([e], { device: trusted, globalAutoFill: false }));
    expect(g.kind === 'MATCH' && g.auto).toEqual({ decision: 'DISABLED', reason: 'GLOBAL' });
  });
  it('kayit duzeyi veto guvene ragmen otomatik doldurmayi engeller', () => {
    const v = { ...e, autoFillEnabled: false };
    expect(auto('https://app.example.com/', ctx([v], { device: { trusts: [trust('https://app.example.com', v)], preferred: [] } }))).toEqual({ decision: 'ENTRY_VETO', entryId: v.id });
  });
});

describe('A067/A068 cok hesap ve varsayilan baglama', () => {
  const a = E('A', [O('https://app.example.com')]);
  const b = E('B', [O('https://app.example.com')]);
  const url = 'https://app.example.com/';

  it('esit uygun birden cok kayit: ilk/son kullanilan secilmez, secim beklenir', () => {
    const t = { trusts: [trust('https://app.example.com', a), trust('https://app.example.com', b)], preferred: [] };
    expect(auto(url, ctx([a, b], { device: t }))).toEqual({ decision: 'AMBIGUOUS', entryIds: [a.id, b.id] });
    expect(auto(url, ctx([b, a], { device: t }))).toEqual({ decision: 'AMBIGUOUS', entryIds: [b.id, a.id] }); // sira degisse de rastgele secim yok
  });

  it('acik varsayilan exact origin+entry+guncel scopeRevision ile gecerli', () => {
    const t = { trusts: [trust('https://app.example.com', b)], preferred: [{ origin: 'https://app.example.com', entryId: b.id, scopeRevision: b.scopeRevision }] };
    expect(auto(url, ctx([a, b], { device: t }))).toEqual({ decision: 'FILL', entryId: b.id, via: 'USER_TRUST' });
  });

  it('kapsam degisimi / baska origin / silinen kayit varsayilani ve guveni gecersizlestirir', () => {
    const bNew = { ...b, scopeRevision: b.scopeRevision + 1 };
    const t = { trusts: [trust('https://app.example.com', b)], preferred: [{ origin: 'https://app.example.com', entryId: b.id, scopeRevision: b.scopeRevision }] };
    expect(auto(url, ctx([a, bNew], { device: t })).decision).toBe('AMBIGUOUS'); // varsayilan eski revizyon
    const other = { trusts: [], preferred: [{ origin: 'https://baska.example.com', entryId: b.id, scopeRevision: b.scopeRevision }] };
    expect(auto(url, ctx([a, b], { device: other })).decision).toBe('AMBIGUOUS');
    expect(auto(url, ctx([a], { device: t }))).toEqual({ decision: 'NEEDS_TRUST', entryId: a.id }); // silinen kayit: kalan tek hesap guvensiz
  });

  it('tek kayit: guven scopeRevision degisince gecersiz (parola guncellemesi gecersizlestirmez)', () => {
    const t = { trusts: [trust('https://app.example.com', a)], preferred: [] };
    expect(auto(url, ctx([a], { device: t })).decision).toBe('FILL');
    expect(auto(url, ctx([{ ...a, password: 'yeni-parola' }], { device: t })).decision).toBe('FILL');
    expect(auto(url, ctx([{ ...a, scopeRevision: a.scopeRevision + 1 }], { device: t })).decision).toBe('NEEDS_TRUST');
  });

  it('guven baska origin icin gecerli degil', () => {
    const t = { trusts: [trust('https://baska.example.com', a)], preferred: [] };
    expect(auto(url, ctx([a], { device: t })).decision).toBe('NEEDS_TRUST');
  });
});

describe('A070 managed allow siniri', () => {
  const e = E('hesap', [O('https://app.example.com')]);
  const approved = { approvedAutoFillOrigins: ['https://app.example.com'] };

  it('exact origin onayi kullanici adimini kaldirir (FILL via POLICY_APPROVED)', () => {
    expect(auto('https://app.example.com/', ctx([e], { policy: approved }))).toEqual({ decision: 'FILL', entryId: e.id, via: 'POLICY_APPROVED' });
  });
  it('kayit scope\'u olmadan onay hicbir sey doldurmaz', () => {
    expect(matchSite('https://app.example.com/', ctx([], { policy: approved })).kind).toBe('NO_MATCH');
    expect(matchSite('https://app.example.com/', ctx([E('x', [O('https://baska.example.com')])], { policy: approved })).kind).toBe('NO_MATCH');
  });
  it('kullanici global kapali / kayit vetosu / blockedOrigins / policy.allowAutoFill=false onayi asar', () => {
    expect(auto('https://app.example.com/', ctx([e], { policy: approved, globalAutoFill: false })).decision).toBe('DISABLED');
    expect(auto('https://app.example.com/', ctx([{ ...e, autoFillEnabled: false }], { policy: approved })).decision).toBe('ENTRY_VETO');
    expect(matchSite('https://app.example.com/', ctx([e], { policy: { ...approved, blockedOrigins: ['https://app.example.com'] } })).kind).toBe('DENIED_ORIGIN');
    expect(auto('https://app.example.com/', ctx([e], { policy: { ...approved, allowAutoFill: false } })).decision).toBe('DISABLED');
  });
  it('onay baska origin icin gecerli degil; alt alan genisletmez', () => {
    expect(auto('https://x.example.com/', ctx([E('y', [O('https://x.example.com')])], { policy: approved })).decision).toBe('NEEDS_TRUST');
  });
});

describe('A076 username istisnasi', () => {
  it('usernameOverride yalniz kendi kuralinda; ortak hesap diger origin\'de kendi kullanici adini kullanir', () => {
    const shared = E('ortak', [CORP, O('https://ozel.innova.com.tr', 'servis-hesabi')], { username: 'ortak-kullanici' });
    const r1 = matchSite('https://ozel.innova.com.tr/', ctx([shared]));
    expect(r1.kind === 'MATCH' && r1.candidates[0]!.username).toBe('servis-hesabi');
    expect(r1.kind === 'MATCH' && r1.tier).toBe('EXACT_ORIGIN');
    const r2 = matchSite('https://jira.innova.com.tr/', ctx([shared]));
    expect(r2.kind === 'MATCH' && r2.candidates[0]!.username).toBe('ortak-kullanici');
    expect(r2.kind === 'MATCH' && r2.candidates[0]!.entryId).toBe(shared.id); // ayni parola kaydi
  });
  it('baska kaydin username\'ini bozmaz', () => {
    const a = E('a', [O('https://x.example.com', 'ozel')], { username: 'a-user' });
    const b = E('b', [O('https://y.example.com')], { username: 'b-user' });
    const r = matchSite('https://y.example.com/', ctx([a, b]));
    expect(r.kind === 'MATCH' && r.candidates.map((c) => c.username)).toEqual(['b-user']);
  });
});

describe('A075 destek disi origin', () => {
  const e = E('x', [O('https://app.example.com')]);
  it.each(['http://app.example.com/', 'data:text/html,x', 'blob:https://app.example.com/u', 'file:///x', 'about:blank', 'https://127.0.0.1/', 'https://localhost/', 'https://[::1]/'])(
    '%s -> UNSUPPORTED', (u) => expect(matchSite(u, ctx([e], { normalize: {} })).kind).toBe('UNSUPPORTED'),
  );
  it('.test hostlari uretim yapilandirmasinda UNSUPPORTED', () => {
    expect(matchSite('https://app.example.test/', ctx([E('t', [O('https://app.example.test')])], { normalize: {} })).kind).toBe('UNSUPPORTED');
  });
});
