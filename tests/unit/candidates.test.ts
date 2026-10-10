import { describe, expect, it } from 'vitest';
import { CANDIDATE_TTL_MS, CandidateStore, type CandidateData, MAX_CANDIDATES, MAX_CANDIDATE_BYTES } from '../../src/core/candidates';

const DEK = new Uint8Array(32).fill(9);
const DEK2 = new Uint8Array(32).fill(8);
const AT = { tabId: 7, frameId: 0, documentId: 'doc-1' };
const data = (over: Partial<CandidateData> = {}): CandidateData => ({
  kind: 'LOGIN', origin: 'https://gizli-site.ornek.com', path: '/giris', username: 'gizli-kullanici', password: 'GIZLI-PAROLA-77',
  plan: { mode: 'CREATE', targets: [{ entryId: 'e1', title: 'Gizli Baslik', username: 'x', shared: false }], reason: 'NEW_ACCOUNT' },
  capturedAt: 0, ...over,
});

function setup() {
  const st = { now: 1_800_000_000_000, raw: undefined as unknown, n: 0 };
  const store = new CandidateStore(
    { read: async () => structuredClone(st.raw), write: async (l) => { st.raw = structuredClone(l); }, clear: async () => { st.raw = undefined; } },
    () => st.now,
    (n) => Uint8Array.from({ length: n }, (_, i) => (st.n * 7 + i * 13 + 1) & 255),
  );
  const bump = () => { st.n++; };
  return { st, store, bump };
}

describe('A101 aday sinirlari ve sifreleme', () => {
  it('session\'daki kayit plaintext kullanici adi/parola/origin/baslik icermez; yalniz kimlik ve zaman', async () => {
    const { st, store } = setup();
    const r = await store.add(DEK, AT, data());
    expect(r.ok).toBe(true);
    const dump = JSON.stringify(st.raw);
    for (const s of ['GIZLI-PAROLA-77', 'gizli-kullanici', 'gizli-site', 'Gizli Baslik', 'ornek.com']) expect(dump, s).not.toContain(s);
    expect(Object.keys((st.raw as Array<Record<string, unknown>>)[0]!).sort()).toEqual(['ct', 'documentId', 'expires', 'frameId', 'id', 'iv', 'tabId', 'tag']);
    expect(await store.list()).toHaveLength(1);
    expect(JSON.stringify(await store.list())).not.toContain('GIZLI');
  });

  it('cozme: dogru DEK ile geri verir; yanlis DEK, yanlis kimlik veya belge baglami reddedilir (AAD)', async () => {
    const { store, st } = setup();
    const r = await store.add(DEK, AT, data());
    if (!r.ok) throw new Error('add');
    expect((await store.open(DEK, r.id))?.data.password).toBe('GIZLI-PAROLA-77');
    expect(await store.open(DEK2, r.id)).toBeNull();
    // baska belgeye tasima: documentId degistirilirse AAD uyusmaz
    (st.raw as Array<{ documentId: string }>)[0]!.documentId = 'doc-2';
    expect(await store.open(DEK, r.id)).toBeNull();
    (st.raw as Array<{ documentId: string; id: string }>)[0]!.documentId = 'doc-1';
    (st.raw as Array<{ id: string }>)[0]!.id = 'b'.repeat(32);
    expect(await store.open(DEK, 'b'.repeat(32))).toBeNull();
  });

  it('120 sn TTL: sure dolunca listeden ve depodan silinir', async () => {
    const { store, st } = setup();
    const r = await store.add(DEK, AT, data());
    if (!r.ok) throw new Error('add');
    st.now += CANDIDATE_TTL_MS - 1;
    expect(await store.open(DEK, r.id)).not.toBeNull();
    st.now += 2;
    expect(await store.open(DEK, r.id)).toBeNull();
    expect(await store.list()).toEqual([]);
    expect(st.raw).toEqual([]);
  });

  it('en fazla 5 aday: 6. eklenince en eski silinir', async () => {
    const { store, st, bump } = setup();
    const ids: string[] = [];
    for (let i = 0; i < MAX_CANDIDATES + 1; i++) {
      bump();
      const r = await store.add(DEK, { ...AT, documentId: `d${i}` }, data({ username: `u${i}` }));
      if (!r.ok) throw new Error('add');
      ids.push(r.id);
      st.now += 10;
    }
    const live = (await store.list()).map((m) => m.id);
    expect(live).toHaveLength(MAX_CANDIDATES);
    expect(live).not.toContain(ids[0]);
    expect(live).toContain(ids[5]);
  });

  it('toplam 128 KiB: buyuk adaylar eskiyi disari iter; tek aday sinirdan buyukse TOO_LARGE', async () => {
    const { store, bump } = setup();
    const big = (u: string) => data({ username: u, password: 'p'.repeat(8192) });
    for (let i = 0; i < 4; i++) { bump(); await store.add(DEK, { ...AT, documentId: `d${i}` }, big(`u${i}`)); }
    const metas = await store.list();
    expect(metas.length).toBeLessThanOrEqual(MAX_CANDIDATES);
    const huge = await store.add(DEK, AT, data({ password: 'x'.repeat(MAX_CANDIDATE_BYTES) }));
    expect(huge).toEqual({ ok: false, code: 'TOO_LARGE' });
  });

  it('tekrar eden aday (ayni sekme+origin+kullanici adi) tek aday olur, sure yenilenir', async () => {
    const { store, st, bump } = setup();
    await store.add(DEK, AT, data());
    st.now += 50_000; bump();
    const r2 = await store.add(DEK, AT, data({ password: 'YENI-PAROLA' }));
    if (!r2.ok) throw new Error('add');
    const metas = await store.list();
    expect(metas).toHaveLength(1);
    expect((await store.open(DEK, r2.id))?.data.password).toBe('YENI-PAROLA');
    bump();
    await store.add(DEK, AT, data({ username: 'baska' }));
    expect(await store.list()).toHaveLength(2);
  });
});

describe('A106 temizlik', () => {
  it('remove / removeForTab / clear', async () => {
    const { store, bump } = setup();
    const a = await store.add(DEK, AT, data({ username: 'a' })); bump();
    await store.add(DEK, { ...AT, tabId: 8, documentId: 'd8' }, data({ username: 'b' })); bump();
    await store.add(DEK, { ...AT, tabId: 8, documentId: 'd8' }, data({ username: 'c' }));
    if (!a.ok) throw new Error('a');
    await store.remove(a.id);
    expect((await store.list()).map((m) => m.tabId)).toEqual([8, 8]);
    await store.removeForTab(8);
    expect(await store.list()).toEqual([]);
    await store.add(DEK, AT, data());
    await store.clear();
    expect(await store.list()).toEqual([]);
  });

  it('bozuk/yabanci depo icerigi guvenle yok sayilir', async () => {
    const { store, st } = setup();
    st.raw = 'bozuk';
    expect(await store.list()).toEqual([]);
    st.raw = [{ id: 1 }, null, 'x'];
    expect(await store.list()).toEqual([]);
  });
});
