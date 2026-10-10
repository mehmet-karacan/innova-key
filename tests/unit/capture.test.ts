import { describe, expect, it, vi } from 'vitest';
import { CaptureCoordinator, type Analysis, type CaptureDeps } from '../../src/core/capture';
import { CandidateStore, CANDIDATE_TTL_MS } from '../../src/core/candidates';
import type { FillPlatform, SenderInfo } from '../../src/core/fill';
import type { Plan } from '../../src/domain/capture-rules';
import type { FrameInfo } from '../../src/domain/fill-rules';

const T = { allowTestHosts: true };
const ORIGIN = 'https://app.ornek.test';
const URL0 = `${ORIGIN}/giris`;
const DEK = new Uint8Array(32).fill(5);
const F = (frameId: number, parentFrameId: number, url: string, documentId = `doc-${frameId}`): FrameInfo => ({ frameId, parentFrameId, url, documentId, documentLifecycle: 'active' });
const S = (over: Partial<SenderInfo> = {}): SenderInfo => ({ tabId: 7, frameId: 0, documentId: 'doc-0', url: URL0, documentLifecycle: 'active', ...over });
const PLAN_CREATE: Plan = { mode: 'CREATE', targets: [], reason: 'NO_MATCH' };
const PLAN_UPDATE: Plan = { mode: 'UPDATE', targets: [{ entryId: 'e1', title: 'Hesap', username: 'ali', shared: false }], preselect: 'e1', reason: 'PASSWORD_CHANGED' };
const REQ = { kind: 'LOGIN' as const, username: 'ali', password: 'GIZLI-PAROLA-9' };

function env(over: { session?: boolean; permission?: boolean; analysis?: Analysis; tabActive?: boolean; frames?: FrameInfo[]; analyzeUrls?: string[] } = {}) {
  const st = {
    now: 1_800_000_000_000, n: 0, raw: undefined as unknown,
    session: over.session ?? true, permission: over.permission ?? true,
    analysis: over.analysis ?? ({ ok: true, origin: ORIGIN, plan: PLAN_CREATE } as Analysis),
    tabActive: over.tabActive ?? true, frames: over.frames ?? [F(0, -1, URL0)],
    analyzeCalls: 0,
  };
  const store = new CandidateStore(
    { read: async () => structuredClone(st.raw), write: async (l) => { st.raw = structuredClone(l); }, clear: async () => { st.raw = undefined; } },
    () => st.now, (n) => Uint8Array.from({ length: n }, (_, i) => (++st.n * 11 + i) & 255),
  );
  const platform: FillPlatform = {
    getAllFrames: async () => st.frames, getTab: async () => ({ active: st.tabActive, windowId: 1 }),
    isWindowFocused: async () => true, now: () => st.now, randomHex: () => 'x',
  };
  const createEntry = vi.fn(async (_s: unknown, _a: { origin: string; username: string; password: string; title: string }) => ({ id: 'yeni-id' }));
  const updatePassword = vi.fn(async (_s: unknown, _id: string, _pw: string) => undefined);
  const onChange = vi.fn();
  const deps: CaptureDeps = {
    platform, norm: T, store, now: () => st.now,
    withSession: async (fn) => (st.session ? fn({ epochId: 'ep1', dek: DEK.slice(), vaultId: 'v1', keyEpoch: 1 }) : null),
    hasPermission: async () => st.permission,
    analyze: async (url: string, captured) => { st.analyzeCalls++; over.analyzeUrls?.push(url); return st.analysis; },
    createEntry, updatePassword, onChange,
  };
  return { st, store, cc: new CaptureCoordinator(deps), createEntry, updatePassword, onChange };
}

describe('A097 aday onay oncesi kalici kayit yok; onaydan sonra dogru kaynak kapsamiyla kayit', () => {
  it('capture -> aday var, kasa yazilmadi; confirm CREATE -> createEntry(kaynak origin), aday silinir', async () => {
    const e = env();
    expect(await e.cc.capture(S(), REQ)).toEqual({ ok: true });
    expect(e.createEntry).not.toHaveBeenCalled();
    expect(e.updatePassword).not.toHaveBeenCalled();
    const [v] = (await e.cc.list(7))!;
    expect(v).toMatchObject({ mode: 'CREATE', origin: ORIGIN, username: 'ali', kind: 'LOGIN' });
    expect(JSON.stringify(v)).not.toContain('GIZLI-PAROLA'); // gorunum parolasiz
    const r = await e.cc.confirm(v!.id, { action: 'CREATE', title: 'Benim hesabim' });
    expect(r).toEqual({ ok: true, entryId: 'yeni-id' });
    expect(e.createEntry).toHaveBeenCalledWith(expect.anything(), { origin: ORIGIN, username: 'ali', password: 'GIZLI-PAROLA-9', title: 'Benim hesabim' });
    expect(await e.cc.list(7)).toEqual([]);
    expect(e.onChange).toHaveBeenCalledWith(7);
  });

  it('varsayilan baslik host adidir', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    await e.cc.confirm(v!.id, { action: 'CREATE' });
    expect(e.createEntry.mock.calls[0]![1].title).toBe('app.ornek.test');
  });

  it('iptal (dismiss) adayi siler ve hicbir sey yazmaz', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    await e.cc.dismiss(v!.id);
    expect(await e.cc.list(7)).toEqual([]);
    expect(e.createEntry).not.toHaveBeenCalled();
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'NOT_FOUND' });
  });
});

describe('A098/A099 guncelleme ayrimi ve hedef', () => {
  it('UPDATE onerisi: parola yalniz secili uygun hedefe yazilir; baska hedef reddedilir; CREATE ayni kullanici adinda EXISTS', async () => {
    const e = env({ analysis: { ok: true, origin: ORIGIN, plan: PLAN_UPDATE } });
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    expect(v).toMatchObject({ mode: 'UPDATE', preselect: 'e1' });
    expect(await e.cc.confirm(v!.id, { action: 'UPDATE', targetEntryId: 'baska-kayit' })).toEqual({ ok: false, code: 'NOT_ELIGIBLE' });
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'EXISTS' }); // ayni kullanici adi: yeni kayit yok
    expect(e.updatePassword).not.toHaveBeenCalled();
    expect(await e.cc.confirm(v!.id, { action: 'UPDATE', targetEntryId: 'e1' })).toEqual({ ok: true, entryId: 'e1' });
    expect(e.updatePassword).toHaveBeenCalledWith(expect.anything(), 'e1', 'GIZLI-PAROLA-9');
  });

  it('degisiklik yoksa (ayni parola) aday olusmaz', async () => {
    const e = env({ analysis: { ok: true, origin: ORIGIN, plan: { mode: 'NONE', targets: [], reason: 'SAME_PASSWORD' } } });
    expect(await e.cc.capture(S(), REQ)).toEqual({ ok: false, code: 'NO_CHANGE' });
    expect(await e.cc.list(7)).toEqual([]);
    expect(e.onChange).not.toHaveBeenCalled();
  });
});

describe('A100/A102 izin ve kilit', () => {
  it('izinsiz site: aday yok (gizli izleme yok)', async () => {
    const e = env({ permission: false });
    expect(await e.cc.capture(S(), REQ)).toEqual({ ok: false, code: 'NO_PERMISSION' });
    expect(e.st.raw).toBeUndefined();
    expect(e.st.analyzeCalls).toBe(0);
  });

  it('kilitliyken parola toplanmaz: islenmez, saklanmaz, analiz bile cagrilmaz', async () => {
    const e = env({ session: false });
    expect(await e.cc.capture(S(), REQ)).toEqual({ ok: false, code: 'LOCKED' });
    expect(e.st.raw).toBeUndefined();
    expect(e.st.analyzeCalls).toBe(0);
    expect(await e.cc.list(7)).toBeNull();
  });

  it('arka sekme, yabanci ata zinciri, eksik belge reddedilir', async () => {
    expect(await env({ tabActive: false }).cc.capture(S(), REQ)).toEqual({ ok: false, code: 'INACTIVE_TAB' });
    const frames = [F(0, -1, URL0), F(1, 0, 'https://evil.ornek.test/x'), F(2, 1, 'https://app.ornek.test/in')];
    expect(await env({ frames }).cc.capture(S({ frameId: 2, documentId: 'doc-2', url: 'https://app.ornek.test/in' }), REQ)).toEqual({ ok: false, code: 'FOREIGN_ANCESTOR' });
    expect(await env().cc.capture(S({ documentId: undefined }), REQ)).toEqual({ ok: false, code: 'NO_DOCUMENT' });
  });

  it('politika/kapsam reddi (core analizi): aday olusmaz', async () => {
    for (const code of ['POLICY_BLOCKED', 'DENIED_ORIGIN', 'UNSUPPORTED'] as const) {
      const e = env({ analysis: { ok: false, code } });
      expect(await e.cc.capture(S(), REQ)).toEqual({ ok: false, code });
      expect(e.st.raw).toBeUndefined();
    }
  });

  it('gecersiz girdi: bos parola, asiri uzunluk, gecersiz tur', async () => {
    const e = env();
    for (const bad of [{ ...REQ, password: '' }, { ...REQ, password: 'p'.repeat(8193) }, { ...REQ, username: 'u'.repeat(1025) }, { ...REQ, kind: 'X' as never }]) {
      expect(await e.cc.capture(S(), bad)).toEqual({ ok: false, code: 'INVALID_INPUT' });
    }
    expect(e.st.raw).toBeUndefined();
  });
});

describe('A104 kaynak baglama', () => {
  it('aday kaynak origin\'ini korur; onay aninda kaynak degisirse reddedilir', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    expect(v!.origin).toBe(ORIGIN); // giris sonrasi baska sayfa/origin adayin kapsamini degistirmez
    e.st.analysis = { ok: true, origin: 'https://baska.ornek.test', plan: PLAN_CREATE };
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'NOT_ELIGIBLE' });
    expect(e.createEntry).not.toHaveBeenCalled();
    expect(await e.cc.list(7)).toEqual([]); // gecersiz aday silindi
  });
});

describe('A107 izin/politika yarisi', () => {
  it('onay aninda host izni kaldirilmissa yazilmaz ve aday silinir', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    e.st.permission = false;
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'NO_PERMISSION' });
    expect(e.createEntry).not.toHaveBeenCalled();
    e.st.permission = true;
    expect(await e.cc.list(7)).toEqual([]);
  });

  it('onay aninda politika engellediyse (DENIED_ORIGIN/POLICY_BLOCKED) yazilmaz ve aday silinir', async () => {
    for (const code of ['DENIED_ORIGIN', 'POLICY_BLOCKED'] as const) {
      const e = env();
      await e.cc.capture(S(), REQ);
      const [v] = (await e.cc.list(7))!;
      e.st.analysis = { ok: false, code };
      expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code });
      expect(e.createEntry).not.toHaveBeenCalled();
      expect(await e.cc.list(7)).toEqual([]);
    }
  });

  it('onay aninda kilitliyse LOCKED; yazim hatasi WRITE_FAILED ve aday korunur degil sessiz basari yok', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    e.st.session = false;
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'LOCKED' });
    e.st.session = true;
    e.createEntry.mockRejectedValueOnce(new Error('QUOTA'));
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'WRITE_FAILED' });
  });
});

describe('A106 temizlik', () => {
  it('TTL dolunca aday gecersiz', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    e.st.now += CANDIDATE_TTL_MS + 1;
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(e.createEntry).not.toHaveBeenCalled();
  });

  it('F06/PROD-022: EXACT_PATH adayinda confirm yakalanan path kapsamini korur; root fallback duplicate kapsam uretmez', async () => {
    // capture /giris path'inde yapildi; confirm aninda analyze URL'si root '/' degil yakalanan path olmali
    const analyzeUrls: string[] = [];
    const e2 = env({ analyzeUrls });
    await e2.cc.capture(S(), REQ); // S().url = https://app.ornek.test/giris
    const [v] = (await e2.cc.list(7))!;
    await e2.cc.confirm(v!.id, { action: 'CREATE' });
    // capture 1 cagri (sayfa URL'si), confirm 1 cagri (adayin kaynagi)
    expect(analyzeUrls.length).toBe(2);
    // F06: eski kaynakta confirm `${origin}/` (root) gonderiyordu; yakalanan path korunmali
    expect(analyzeUrls[0]).toBe('https://app.ornek.test/giris');
    expect(analyzeUrls[1]!.startsWith('https://app.ornek.test')).toBe(true);
    expect(analyzeUrls[1]).not.toBe('https://app.ornek.test/'); // root fallback yok
  });

  it('F06/PROD-021: ayni adayin iki eszamanli confirm CREATE islemi en fazla bir kayit uretir (claim)', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    const [a, b] = await Promise.all([
      e.cc.confirm(v!.id, { action: 'CREATE' }),
      e.cc.confirm(v!.id, { action: 'CREATE' }),
    ]);
    const okCount = [a, b].filter((r) => r.ok).length;
    expect(okCount).toBe(1); // eski kaynakta 2 (iki create); digeri CONFLICT/NOT_FOUND
    expect(e.createEntry).toHaveBeenCalledTimes(1);
  });

  it('F06/PROD-021: yanit kaybi retrysi ikinci kayit uretmez (ayni onay kimligi idempotent)', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: true, entryId: 'yeni-id' });
    // yanit kayboldu varsayimi: UI ayni confirm'i tekrar gonderir -> ikinci kayit yok
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(e.createEntry).toHaveBeenCalledTimes(1);
  });

  it('clearAll (kilit/politika/izin degisimi) ve clearTab; tekrar onay (replay) bulunamaz', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    const [v] = (await e.cc.list(7))!;
    await e.cc.clearAll();
    expect(e.st.raw).toBeUndefined();
    expect(await e.cc.confirm(v!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    await e.cc.capture(S(), REQ);
    await e.cc.clearTab(7);
    expect(await e.cc.list(7)).toEqual([]);
    await e.cc.capture(S(), REQ);
    const [w] = (await e.cc.list(7))!;
    await e.cc.confirm(w!.id, { action: 'CREATE' });
    expect(await e.cc.confirm(w!.id, { action: 'CREATE' })).toEqual({ ok: false, code: 'NOT_FOUND' });
    expect(e.createEntry).toHaveBeenCalledTimes(1);
  });

  it('list yalniz istenen sekmenin adaylarini gosterir', async () => {
    const e = env();
    await e.cc.capture(S(), REQ);
    expect(await e.cc.list(8)).toEqual([]);
    expect((await e.cc.list(7))!.length).toBe(1);
  });
});
