import { describe, expect, it } from 'vitest';
import { FillCoordinator, type FillDeps, type FillPlatform, OP_TTL_MS, type SenderInfo, type SiteDecision, type TabState } from '../../src/core/fill';
import { autocompleteKind, disqualifier } from '../../src/domain/field-rules';
import { formActionAllowed, type FrameInfo, validateFrameChain } from '../../src/domain/fill-rules';

const T = { allowTestHosts: true };
const F = (frameId: number, parentFrameId: number, url: string, documentId: string | undefined = `doc-${frameId}`, documentLifecycle: string | undefined = 'active'): FrameInfo => ({
  frameId, parentFrameId, url, documentId, documentLifecycle,
});
const TOP = 'https://app.ornek.test/giris';

describe('A082/A083/A084 frame zinciri', () => {
  it('ayni origin top-level ve ic ice iframe zinciri kabul', () => {
    const frames = [F(0, -1, TOP), F(1, 0, 'https://app.ornek.test/frame'), F(2, 1, 'https://app.ornek.test/frame2')];
    expect(validateFrameChain(frames, 2, 'doc-2', T)).toEqual({ ok: true, origin: 'https://app.ornek.test', depth: 2 });
    expect(validateFrameChain(frames, 0, 'doc-0', T)).toEqual({ ok: true, origin: 'https://app.ornek.test', depth: 0 });
  });

  it('araya giren yabanci ata: ust ve alt host ayni gorunse bile reddedilir', () => {
    const frames = [F(0, -1, TOP), F(1, 0, 'https://evil.ornek.test/x'), F(2, 1, 'https://app.ornek.test/gizli')];
    expect(validateFrameChain(frames, 2, 'doc-2', T)).toEqual({ ok: false, code: 'FOREIGN_ANCESTOR' });
  });

  it('farkli port, farkli alt alan, farkli protokol farkli origin', () => {
    for (const u of ['https://app.ornek.test:8443/x', 'https://x.app.ornek.test/x', 'http://app.ornek.test/x']) {
      const r = validateFrameChain([F(0, -1, TOP), F(1, 0, u)], 1, 'doc-1', T);
      expect(r.ok, u).toBe(false);
    }
  });

  it.each(['about:blank', 'about:srcdoc', 'data:text/html,x', 'blob:https://app.ornek.test/u', 'javascript:1', '', 'file:///x'])('opaque/srcdoc/bos adres %s reddedilir (gonderen ya da ata)', (u) => {
    expect(validateFrameChain([F(0, -1, u)], 0, 'doc-0', T)).toMatchObject({ ok: false, code: 'OPAQUE' });
    expect(validateFrameChain([F(0, -1, u), F(1, 0, TOP)], 1, 'doc-1', T)).toMatchObject({ ok: false });
  });

  it('eksik belge kimligi / gonderenle uyusmayan belge / bilinmeyen frame / kopuk zincir / dongu', () => {
    expect(validateFrameChain([F(0, -1, TOP, '')], 0, 'doc-0', T)).toEqual({ ok: false, code: 'NO_DOCUMENT' });
    expect(validateFrameChain([F(0, -1, TOP)], 0, undefined, T)).toEqual({ ok: false, code: 'NO_DOCUMENT' });
    expect(validateFrameChain([F(0, -1, TOP)], 0, 'baska-belge', T)).toEqual({ ok: false, code: 'NO_DOCUMENT' }); // gezinme yarisi
    expect(validateFrameChain([F(0, -1, TOP)], 9, 'doc-9', T)).toEqual({ ok: false, code: 'FRAME_UNKNOWN' });
    expect(validateFrameChain([F(1, 5, TOP)], 1, 'doc-1', T)).toEqual({ ok: false, code: 'FRAME_UNKNOWN' }); // ata listede yok
    expect(validateFrameChain([F(1, 2, TOP), F(2, 1, TOP)], 1, 'doc-1', T)).toEqual({ ok: false, code: 'FRAME_UNKNOWN' });
    expect(validateFrameChain([F(0, -1, TOP, 'd0', 'prerender')], 0, 'd0', T)).toEqual({ ok: false, code: 'INACTIVE' });
    expect(validateFrameChain([F(0, -1, TOP, 'd0', 'active'), F(1, 0, TOP, 'd1', 'cached')], 1, 'd1', T)).toEqual({ ok: false, code: 'INACTIVE' });
    expect(validateFrameChain([F(0, -1, TOP, '', 'active'), F(1, 0, TOP)], 1, 'doc-1', T)).toEqual({ ok: false, code: 'NO_DOCUMENT' });
  });

  it('desteklenmeyen host (IP/localhost/http) uretimde UNSUPPORTED', () => {
    expect(validateFrameChain([F(0, -1, 'https://10.0.0.1/')], 0, 'doc-0')).toEqual({ ok: false, code: 'UNSUPPORTED' });
    expect(validateFrameChain([F(0, -1, 'https://app.ornek.test/')], 0, 'doc-0')).toEqual({ ok: false, code: 'UNSUPPORTED' }); // .test yalniz test yapilandirmasinda
  });
});

describe('A087 form action siniri', () => {
  it('bos / ayni origin kabul; yabanci origin, http, javascript, data, userinfo reddedilir', () => {
    expect(formActionAllowed('', TOP, T)).toBe(true);
    expect(formActionAllowed(undefined, TOP, T)).toBe(true);
    expect(formActionAllowed('/login', TOP, T)).toBe(true);
    expect(formActionAllowed('https://app.ornek.test/post?x=1', TOP, T)).toBe(true);
    for (const a of ['https://evil.ornek.test/collect', 'http://app.ornek.test/login', 'javascript:alert(1)', 'data:text/html,x', 'https://u:p@app.ornek.test/x', 'https://app.ornek.test:8443/x', '//evil.ornek.test/x', 'https://app.ornek.test.evil.test/x']) {
      expect(formActionAllowed(a, TOP, T), a).toBe(false);
    }
    expect(formActionAllowed('/x', 'http://app.ornek.test/', T)).toBe(false); // belge HTTP
  });
});

describe('A086 alan siniflandirma', () => {
  it('autocomplete belirtecleri', () => {
    expect(autocompleteKind('current-password')).toBe('current-password');
    expect(autocompleteKind('section-login username')).toBe('username');
    expect(autocompleteKind('new-password')).toBe('new-password');
    expect(autocompleteKind('one-time-code')).toBe('one-time-code');
    expect(autocompleteKind('cc-csc')).toBe('payment');
    expect(autocompleteKind('off')).toBe('other');
    expect(autocompleteKind(null)).toBeNull();
    expect(autocompleteKind('   ')).toBeNull();
  });

  it.each([
    [{ type: 'password', autocomplete: 'new-password' }, 'NEW_PASSWORD'],
    [{ type: 'text', autocomplete: 'one-time-code' }, 'OTP'],
    [{ type: 'text', name: 'otp' }, 'OTP'],
    [{ type: 'text', placeholder: 'SMS doğrulama kodu' }, 'OTP'],
    [{ type: 'text', inputMode: 'numeric', maxLength: 6 }, 'OTP'],
    [{ type: 'password', name: 'confirm_password' }, 'CONFIRM'],
    [{ type: 'password', placeholder: 'Parolayı tekrar girin' }, 'CONFIRM'],
    [{ type: 'password', name: 'new_password' }, 'NEW_PASSWORD'],
    [{ type: 'text', name: 'cvv' }, 'PAYMENT'],
    [{ type: 'text', autocomplete: 'cc-number' }, 'PAYMENT'],
    [{ type: 'text', name: 'kart_no' }, 'PAYMENT'],
    [{ type: 'search', name: 'q' }, 'SEARCH'],
    [{ type: 'text', placeholder: 'Ara…', ariaLabel: 'Arama' }, 'SEARCH'],
  ])('%j -> %s', (h, want) => expect(disqualifier(h as never)).toBe(want));

  it.each([
    { type: 'text', name: 'username', autocomplete: 'username' },
    { type: 'email', name: 'email' },
    { type: 'password', name: 'password', autocomplete: 'current-password' },
    { type: 'password', name: 'pass' },
    { type: 'text', name: 'kullanici_adi', placeholder: 'Kullanıcı adı' },
  ])('login adayi: %j', (h) => expect(disqualifier(h)).toBeNull());
});

// ---------- Koordinator ----------
function env(over: { tab?: TabState | null; focused?: boolean | null; frames?: FrameInfo[] | null; decision?: SiteDecision; session?: { epochId: string } | null; permission?: boolean } = {}) {
  const st = {
    now: 1_800_000_000_000, n: 0,
    tab: over.tab === undefined ? { active: true, windowId: 1 } : over.tab,
    focused: over.focused === undefined ? true : over.focused,
    frames: over.frames === undefined ? [F(0, -1, TOP, 'doc-0')] : over.frames,
    decision: over.decision ?? ({ kind: 'FILL', entryId: 'e1', scopeRevision: 1 } as SiteDecision),
    session: over.session === undefined ? { epochId: 'ep1' } : over.session,
    permission: over.permission ?? true,
    decideCalls: 0,
    cred: { username: 'kullanici', password: 'GIZLI-PAROLA', scopeRevision: 1 } as { username: string; password: string; scopeRevision: number } | null,
  };
  const platform: FillPlatform = {
    getAllFrames: async () => st.frames,
    getTab: async () => st.tab,
    isWindowFocused: async () => st.focused,
    now: () => st.now,
    randomHex: (n) => (++st.n).toString(16).padStart(n * 2, '0'),
  };
  const deps: FillDeps = {
    platform, norm: T,
    session: async () => st.session,
    hasPermission: async () => st.permission,
    decide: async () => { st.decideCalls++; return st.decision; },
    credentials: async () => st.cred,
  };
  return { st, fc: new FillCoordinator(deps) };
}
const S = (over: Partial<SenderInfo> = {}): SenderInfo => ({ tabId: 7, frameId: 0, documentId: 'doc-0', url: TOP, documentLifecycle: 'active', ...over });
const REQ = { step: 'both' as const, actions: [''] };

describe('A077/A079/A095 koordinator: tek kullanimlik, tek belgeye bagli', () => {
  it('ayni opId eszamanli iki kez teslim edilirse yalniz biri sir alir (atomik tek kullanim)', async () => {
    const { fc } = env();
    const r = await fc.request(S(), REQ);
    if (!r.ok) throw new Error('request');
    const both = await Promise.all([fc.redeem(S(), r.opId), fc.redeem(S(), r.opId)]);
    expect(both.filter((x) => x.ok)).toHaveLength(1);
    expect(JSON.stringify(both.filter((x) => !x.ok))).toContain('USED');
  });

  it('istek -> opId; teslim: yalniz gerekli alanlar, bir kez; ikinci teslim USED', async () => {
    const { fc } = env();
    const r = await fc.request(S(), REQ);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const got = await fc.redeem(S(), r.opId);
    expect(got).toEqual({ ok: true, step: 'both', username: 'kullanici', password: 'GIZLI-PAROLA', overwrite: false });
    expect(await fc.redeem(S(), r.opId)).toEqual({ ok: false, code: 'USED' }); // replay
  });

  it('adim bazli en az veri: username adiminda parola, password adiminda kullanici adi donmez', async () => {
    const a = env();
    const r1 = await a.fc.request(S(), { step: 'username', actions: [] });
    if (!r1.ok) throw new Error('r1');
    const g1 = await a.fc.redeem(S(), r1.opId);
    expect(g1).toMatchObject({ ok: true, step: 'username', username: 'kullanici' });
    expect(JSON.stringify(g1)).not.toContain('GIZLI');

    const b = env();
    const r2 = await b.fc.request(S(), { step: 'password', actions: [] });
    if (!r2.ok) throw new Error('r2');
    const g2 = await b.fc.redeem(S(), r2.opId);
    expect(g2).toMatchObject({ ok: true, step: 'password', password: 'GIZLI-PAROLA' });
    expect(JSON.stringify(g2)).not.toContain('kullanici');
  });

  it('CS keyfi hesap/origin/frame beyani yetki vermez: karar yalniz core cozumunden', async () => {
    const { fc, st } = env();
    const r = await fc.request(S(), { step: 'both', actions: [''], ...({ entryId: 'baska', origin: 'https://evil.ornek.test', frameId: 99 } as object) } as never);
    if (!r.ok) throw new Error('r');
    expect(st.decideCalls).toBe(1);
    expect(await fc.redeem(S(), r.opId)).toMatchObject({ ok: true, password: 'GIZLI-PAROLA' }); // core'un kendi karari (e1)
  });

  it('A095 eszamanli ayni frame: ikinci istek BUSY; teslimden sonra yeniden istenebilir', async () => {
    const { fc } = env();
    const [a, b] = await Promise.all([fc.request(S(), REQ), fc.request(S(), REQ)]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect([a, b].find((x) => !x.ok)).toEqual({ ok: false, code: 'BUSY' });
    const ok = (a.ok ? a : b) as { ok: true; opId: string };
    await fc.redeem(S(), ok.opId);
    expect((await fc.request(S(), REQ)).ok).toBe(true);
  });

  it('operationId farkli frame/sekme/belge tarafindan kullanilamaz (A080 gezinme yarisi)', async () => {
    for (const other of [S({ documentId: 'yeni-belge' }), S({ frameId: 3 }), S({ tabId: 8 })]) {
      const { fc } = env();
      const r = await fc.request(S(), REQ);
      if (!r.ok) throw new Error('r');
      expect(await fc.redeem(other, r.opId)).toEqual({ ok: false, code: 'STALE_DOCUMENT' });
      expect(await fc.redeem(S(), r.opId)).toEqual({ ok: false, code: 'USED' }); // guvenlik reddi terminal: yeniden kuyruga konmaz
    }
  });

  it('A080: istekten sonra frame yeni belgeye gecti (cekilen frame listesinde belge kimligi degisti) -> teslim reddedilir', async () => {
    const { fc, st } = env();
    const r = await fc.request(S(), REQ);
    if (!r.ok) throw new Error('r');
    st.frames = [F(0, -1, TOP, 'doc-YENI')];
    expect(await fc.redeem(S(), r.opId)).toEqual({ ok: false, code: 'NO_DOCUMENT' });
  });

  it('A087: teslimde action degismisse (yabanci/HTTP) reddedilir, sir donmez', async () => {
    for (const bad of ['https://evil.ornek.test/collect', 'http://app.ornek.test/x', 'javascript:1']) {
      const { fc } = env();
      const r = await fc.request(S(), REQ);
      if (!r.ok) throw new Error('r');
      const got = await fc.redeem(S(), r.opId, [bad]);
      expect(got).toEqual({ ok: false, code: 'FOREIGN_ACTION' });
      expect(JSON.stringify(got)).not.toContain('GIZLI');
    }
    const { fc } = env();
    const r = await fc.request(S(), REQ);
    if (!r.ok) throw new Error('r');
    expect((await fc.redeem(S(), r.opId, ['/login'])).ok).toBe(true);
  });

  it('sure dolumu, bilinmeyen id', async () => {
    const { fc, st } = env();
    const r = await fc.request(S(), REQ);
    if (!r.ok) throw new Error('r');
    st.now += OP_TTL_MS + 1;
    expect(await fc.redeem(S(), r.opId)).toEqual({ ok: false, code: 'EXPIRED' });
    expect(await fc.redeem(S(), 'yok')).toEqual({ ok: false, code: 'UNKNOWN_OP' });
  });
});

describe('A081 aktiflik ve diger kapilar', () => {
  it('arka sekme, odaksiz pencere, prerender/cache belge, eksik sekme', async () => {
    expect(await env({ tab: { active: false, windowId: 1 } }).fc.request(S(), REQ)).toEqual({ ok: false, code: 'INACTIVE_TAB' });
    expect(await env({ focused: false }).fc.request(S(), REQ)).toEqual({ ok: false, code: 'UNFOCUSED_WINDOW' });
    expect(await env().fc.request(S({ documentLifecycle: 'prerender' }), REQ)).toEqual({ ok: false, code: 'INACTIVE' });
    expect(await env({ tab: null }).fc.request(S(), REQ)).toEqual({ ok: false, code: 'TAB_UNKNOWN' });
    expect(await env({ frames: null }).fc.request(S(), REQ)).toEqual({ ok: false, code: 'FRAME_UNKNOWN' });
  });

  it('kilitli, izinsiz, yabanci ata, yabanci action', async () => {
    expect(await env({ session: null }).fc.request(S(), REQ)).toEqual({ ok: false, code: 'LOCKED' });
    expect(await env({ permission: false }).fc.request(S(), REQ)).toEqual({ ok: false, code: 'NO_PERMISSION' });
    const frames = [F(0, -1, TOP), F(1, 0, 'https://evil.ornek.test/x'), F(2, 1, 'https://app.ornek.test/in')];
    expect(await env({ frames }).fc.request(S({ frameId: 2, documentId: 'doc-2', url: 'https://app.ornek.test/in' }), REQ)).toEqual({ ok: false, code: 'FOREIGN_ANCESTOR' });
    expect(await env().fc.request(S(), { step: 'both', actions: ['https://evil.ornek.test/collect'] })).toEqual({ ok: false, code: 'FOREIGN_ACTION' });
    expect(await env().fc.request(S(), { step: 'both', actions: ['http://app.ornek.test/x'] })).toEqual({ ok: false, code: 'FOREIGN_ACTION' });
  });

  it('eslesme/guven/belirsizlik/veto kararlari core karari olarak aynen yansir', async () => {
    for (const code of ['NEEDS_TRUST', 'AMBIGUOUS', 'DISABLED', 'ENTRY_VETO', 'NO_MATCH', 'DENIED_ORIGIN', 'POLICY_BLOCKED'] as const) {
      expect(await env({ decision: { kind: 'DENY', code } }).fc.request(S(), REQ)).toEqual({ ok: false, code });
    }
  });
});

describe('teslimde yeniden dogrulama', () => {
  async function issued() {
    const e = env();
    const r = await e.fc.request(S(), REQ);
    if (!r.ok) throw new Error('r');
    return { ...e, opId: r.opId };
  }

  it('kilit, epoch degisimi, sekme degisimi, izin kaybi, politika/guven kaybi, revizyon degisimi', async () => {
    let c = await issued(); c.st.session = null;
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'LOCKED' });
    c = await issued(); c.st.session = { epochId: 'ep2' };
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'STALE_EPOCH' });
    c = await issued(); c.st.tab = { active: false, windowId: 1 };
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'INACTIVE_TAB' });
    c = await issued(); c.st.permission = false;
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'NO_PERMISSION' });
    c = await issued(); c.st.decision = { kind: 'DENY', code: 'DENIED_ORIGIN' };
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'DENIED_ORIGIN' });
    c = await issued(); c.st.decision = { kind: 'FILL', entryId: 'baska', scopeRevision: 1 };
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'STALE_ENTRY' });
    c = await issued(); c.st.decision = { kind: 'FILL', entryId: 'e1', scopeRevision: 2 };
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'STALE_ENTRY' });
    c = await issued(); c.st.cred = null;
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'NOT_FOUND' });
    c = await issued(); c.st.cred = { username: 'u', password: 'p', scopeRevision: 9 };
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'STALE_ENTRY' });
  });

  it('red sonrasi sir hicbir yanitta yok', async () => {
    const c = await issued();
    c.st.session = null;
    expect(JSON.stringify(await c.fc.redeem(S(), c.opId))).not.toContain('GIZLI');
  });

  it('A093 iptal kancalari: sekme degisimi/gezinme/kilit bekleyen islemi gecersizler', async () => {
    let c = await issued(); c.fc.cancelTab(7);
    expect(await c.fc.redeem(S(), c.opId)).toEqual({ ok: false, code: 'USED' });
    c = await issued(); c.fc.cancelFrame(7, 0);
    expect((await c.fc.redeem(S(), c.opId)).ok).toBe(false);
    c = await issued(); c.fc.cancelAll();
    expect((await c.fc.redeem(S(), c.opId)).ok).toBe(false);
    c = await issued(); c.fc.cancelTab(99); // baska sekme etkilemez
    expect((await c.fc.redeem(S(), c.opId)).ok).toBe(true);
  });
});

describe('A120 neden doldurulmadi (sekme basina son ret nedeni)', () => {
  it('ret nedeni kaydedilir, basarida silinir, 5 dk sonra eskir; sir icermez', async () => {
    const a = env({ session: null });
    await a.fc.request(S(), REQ);
    expect(a.fc.lastDenial(7)).toBe('LOCKED');
    expect(a.fc.lastDenial(8)).toBeNull();
    a.st.now += 301_000;
    expect(a.fc.lastDenial(7)).toBeNull();
    const b = env({ decision: { kind: 'DENY', code: 'NEEDS_TRUST' } });
    await b.fc.request(S(), REQ);
    expect(b.fc.lastDenial(7)).toBe('NEEDS_TRUST');
    b.st.decision = { kind: 'FILL', entryId: 'e1', scopeRevision: 1 };
    expect((await b.fc.request(S(), REQ)).ok).toBe(true);
    expect(b.fc.lastDenial(7)).toBeNull();
    b.fc.cancelTab(7);
    expect(b.fc.lastDenial(7)).toBeNull();
  });
});

describe('A092 iki adimli login', () => {
  it('kullanici adi adimindan sonra parola adimi ayni hesaba baglanir; origin degisince yetki tasinmaz', async () => {
    const { fc, st } = env();
    st.decision = { kind: 'FILL', entryId: 'e1', scopeRevision: 1 };
    const seen: Array<string | undefined> = [];
    const orig = st.decision;
    // decide, flow'dan gelen tercihli hesabi gozlemleyebilsin diye sarmala
    (fc as unknown as { d: FillDeps }).d.decide = async (_u, _m, pref) => { seen.push(pref); return orig; };
    const r1 = await fc.request(S(), { step: 'username', actions: [] });
    if (!r1.ok) throw new Error('r1');
    expect(await fc.redeem(S(), r1.opId)).toMatchObject({ ok: true, step: 'username' });
    expect(fc.stats().flows).toBe(1);
    const r2 = await fc.request(S({ documentId: 'doc-0' }), { step: 'password', actions: [] });
    expect(r2.ok).toBe(true);
    expect(seen.at(-1)).toBe('e1'); // akis baglami hesabi tasidi
    if (r2.ok) expect((await fc.redeem(S(), r2.opId)).ok).toBe(true); // acik islem teslim edilmeden ayni frame icin yeni istek BUSY olurdu
    // baska origin (ayni sekme): akis tasinmaz
    st.frames = [F(0, -1, 'https://baska.ornek.test/giris', 'doc-0')];
    const r3 = await fc.request(S({ url: 'https://baska.ornek.test/giris' }), { step: 'password', actions: [] });
    expect(r3.ok).toBe(true);
    expect(seen.at(-1)).toBeUndefined();
  });

  it('akis baglami suresi dolar ve sekme iptalinde silinir', async () => {
    const { fc, st } = env();
    const r1 = await fc.request(S(), { step: 'username', actions: [] });
    if (!r1.ok) throw new Error('r1');
    await fc.redeem(S(), r1.opId);
    expect(fc.stats().flows).toBe(1);
    fc.cancelTab(7);
    expect(fc.stats().flows).toBe(0);
    void st;
  });
});

describe('F09/PROD-032 odak fail-closed ve BUSY cleanup', () => {
  it('odak bilgisi null (bilinmiyor/hata) otomatik sifre teslimini reddeder (fail-closed)', async () => {
    expect(await env({ focused: null }).fc.request(S(), REQ)).toEqual({ ok: false, code: 'UNFOCUSED_WINDOW' });
    // teslimde de ayni: istek sirasinda odakli, teslim aninda bilinmiyor
    const e = env();
    const r = await e.fc.request(S(), REQ);
    if (!r.ok) throw new Error('r');
    e.st.focused = null;
    expect(await e.fc.redeem(S(), r.opId)).toEqual({ ok: false, code: 'UNFOCUSED_WINDOW' });
  });

  it('adaptör exceptionı sonrasi ayni frame BUSY kalmaz; yeni gecerli istek calisir (exception-safe PENDING)', async () => {
    const e = env();
    // ilk istekte platform exception'i: PENDING slotu finally ile temizlenir
    const orig = e.st.frames;
    const fcAny = e.fc as unknown as { d: FillDeps };
    const origFrames = fcAny.d.platform.getAllFrames;
    fcAny.d.platform.getAllFrames = async () => { throw new Error('adaptator coktu'); };
    const r1 = await e.fc.request(S(), REQ);
    expect(r1.ok).toBe(false);
    fcAny.d.platform.getAllFrames = origFrames;
    void orig;
    // PENDING slotu exception'da silinmeli: yeni istek BUSY degil
    const r2 = await e.fc.request(S(), REQ);
    expect(r2.ok).toBe(true);
  });

  it('gecici hata sonrasi kuyruk olmez; sonsuz retry yok (MAX_ATTEMPTS core tarafinda CS; core istek sinirlamasi yok ama kuyruk canli)', async () => {
    const e = env({ session: null }); // gecici LOCKED
    expect(await e.fc.request(S(), REQ)).toEqual({ ok: false, code: 'LOCKED' });
    e.st.session = { epochId: 'ep1' };
    expect((await e.fc.request(S(), REQ)).ok).toBe(true); // kuyruk canli
  });
});
