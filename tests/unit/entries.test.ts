import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { deleteEntry, EntryValidationError, getEntry, listEntries, revealPassword, saveEntry, setAutoFillPreference, type EntryInput } from '../../src/core/entries';
import { DEFAULT_LIMITS, SessionManager, type SessionPlatform, type SessionRecord } from '../../src/core/session';
import { UnlockService } from '../../src/core/unlock';
import { scopeFromUrlText, validateEntryFields } from '../../src/domain/entry-form';
import { b64decStrict, b64enc } from '../../src/vault/bytes';
import { openVault } from '../../src/vault/crypto';
import { VaultRepository } from '../../src/vault/repository';
import { type Session, VaultService } from '../../src/vault/service';
import { fastKdf, MASTER } from '../helpers';

const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string; errors?: Array<{ field: string; code: string }> }) => (e instanceof EntryValidationError ? `INVALID_ENTRY:${e.errors.map((x) => `${x.field}=${x.code}`).join(',')}` : e.code ?? 'THROWN'));
const SECRET = 'GIZLI-PAROLA-aa11bb22';

async function setup() {
  const repo = await VaultRepository.open(new IDBFactory());
  const svc = new VaultService(repo, fastKdf);
  const session = await svc.create(MASTER);
  return { repo, svc, session };
}
const base = (over: Partial<EntryInput> = {}): EntryInput => ({
  title: 'Jira', username: 'kullanici', notes: 'not', tags: ['is'], autoFillEnabled: true,
  scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://jira.ornek.com' }],
  password: { mode: 'set', value: SECRET }, ...over,
});

describe('A110 kasa akislari (core)', () => {
  it('ekle -> liste/ayrinti parola icermez; reveal parolayi verir', async () => {
    const { svc, session } = await setup();
    const { id } = await saveEntry(svc, session, base(), { opId: 'op-1' });
    const list = await listEntries(svc, session);
    expect(JSON.stringify(list)).not.toContain(SECRET);
    expect(list.entries).toHaveLength(1);
    expect(list.entries[0]).toMatchObject({ title: 'Jira', hasPassword: true, scopeRevision: 1 });
    const d = await getEntry(svc, session, id);
    expect(JSON.stringify(d)).not.toContain(SECRET);
    expect(d?.notes).toBe('not');
    expect(await revealPassword(svc, session, id)).toBe(SECRET);
    expect(await revealPassword(svc, session, crypto.randomUUID())).toBeNull();
  });

  it('parola alanini bos birakmak (keep) mevcut parolayi silmez; acik set degistirir; bos set reddedilir', async () => {
    const { svc, session } = await setup();
    const { id } = await saveEntry(svc, session, base(), { opId: 'a' });
    await saveEntry(svc, session, base({ id, title: 'Jira 2', password: { mode: 'keep' } }), { opId: 'b' });
    expect(await revealPassword(svc, session, id)).toBe(SECRET);
    expect((await getEntry(svc, session, id))?.title).toBe('Jira 2');
    await saveEntry(svc, session, base({ id, password: { mode: 'set', value: 'yeni-parola-9' } }), { opId: 'c' });
    expect(await revealPassword(svc, session, id)).toBe('yeni-parola-9');
    expect(await code(saveEntry(svc, session, base({ id, password: { mode: 'set', value: '' } }), { opId: 'd' }))).toBe('INVALID_ENTRY:password=REQUIRED');
    expect(await revealPassword(svc, session, id)).toBe('yeni-parola-9');
  });

  it('yeni kayitta parola zorunlu; alan hatalari sabit kodlarla donulur (icerik sizmaz)', async () => {
    const { svc, session } = await setup();
    const r = await code(saveEntry(svc, session, base({ title: '', password: { mode: 'keep' }, scopes: [] }), { opId: 'e' }));
    expect(r).toBe('INVALID_ENTRY:title=REQUIRED,password=REQUIRED,scopes=REQUIRED');
    expect((await listEntries(svc, session)).entries).toHaveLength(0);
  });

  it('scopeRevision yalniz kapsam/istisna degisince artar; parola/baslik guncellemesi artirmaz', async () => {
    const { svc, session } = await setup();
    const { id } = await saveEntry(svc, session, base(), { opId: '1' });
    await saveEntry(svc, session, base({ id, password: { mode: 'set', value: 'baska-parola-1' }, title: 'x' }), { opId: '2' });
    expect((await getEntry(svc, session, id))?.scopeRevision).toBe(1);
    await saveEntry(svc, session, base({ id, password: { mode: 'keep' }, scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://jira.ornek.com', usernameOverride: 'servis' }] }), { opId: '3' });
    expect((await getEntry(svc, session, id))?.scopeRevision).toBe(2);
    await saveEntry(svc, session, base({ id, password: { mode: 'keep' }, scopes: [{ type: 'CORPORATE_INNOVA' }] }), { opId: '4' });
    expect((await getEntry(svc, session, id))?.scopeRevision).toBe(3);
    // autoFillEnabled degisimi vetoyu yeniden hesaplatir, scopeRevision'i degistirmez
    await saveEntry(svc, session, base({ id, password: { mode: 'keep' }, scopes: [{ type: 'CORPORATE_INNOVA' }], autoFillEnabled: false }), { opId: '5' });
    expect((await getEntry(svc, session, id))?.scopeRevision).toBe(3);
  });

  it('eszamanli duzenleme: bayat expectedUpdatedAt CONFLICT; kayit kaybi yok', async () => {
    const { svc, session } = await setup();
    const { id } = await saveEntry(svc, session, base(), { opId: '1', now: () => new Date('2026-10-05T10:00:00.000Z') });
    const seen = (await getEntry(svc, session, id))!.updatedAt;
    await saveEntry(svc, session, base({ id, title: 'A', password: { mode: 'keep' }, expectedUpdatedAt: seen }), { opId: '2', now: () => new Date('2026-10-05T10:01:00.000Z') });
    expect(await code(saveEntry(svc, session, base({ id, title: 'B', password: { mode: 'keep' }, expectedUpdatedAt: seen }), { opId: '3' }))).toBe('CONFLICT');
    expect((await getEntry(svc, session, id))?.title).toBe('A');
  });

  it('silme: listeden kalkar; olmayan kayit NOT_FOUND; ayni opId retry duplicate uretmez', async () => {
    const { svc, session } = await setup();
    const a = await saveEntry(svc, session, base({ title: 'A' }), { opId: 'ekle-a' });
    await saveEntry(svc, session, base({ title: 'A-tekrar' }), { opId: 'ekle-a' }); // cevap kayboldu retry: yok sayilir
    expect((await listEntries(svc, session)).entries).toHaveLength(1);
    await deleteEntry(svc, session, a.id, { opId: 'sil-1' });
    expect((await listEntries(svc, session)).entries).toHaveLength(0);
    expect(await code(deleteEntry(svc, session, a.id, { opId: 'sil-2' }))).toBe('NOT_FOUND');
    expect(await code(saveEntry(svc, session, base({ id: crypto.randomUUID(), password: { mode: 'keep' } }), { opId: 'x' }))).toBe('NOT_FOUND');
  });

  it('paralel kayitlar kayipsiz serilestirilir', async () => {
    const { svc, session } = await setup();
    await Promise.all(Array.from({ length: 15 }, (_, i) => saveEntry(svc, session, base({ title: `k${i}` }), { opId: `p${i}` })));
    expect((await listEntries(svc, session)).entries).toHaveLength(15);
  });

  it('A115 (core): HTML/script metni duz metin olarak saklanir ve donulur', async () => {
    const { svc, session } = await setup();
    const evil = '<img src=x onerror=alert(1)><script>alert(2)</script>';
    const { id } = await saveEntry(svc, session, base({ title: evil, username: evil, notes: evil, tags: [evil] }), { opId: 'x1' });
    const d = await getEntry(svc, session, id);
    expect([d?.title, d?.username, d?.notes, d?.tags[0]]).toEqual([evil, evil, evil, evil]);
  });

  it('kilit guard\'i: kilitliyken liste/okuma/yazma reddedilir', async () => {
    const { svc, session } = await setup();
    const locked = () => false;
    expect(await code(listEntries(svc, session, locked))).toBe('LOCKED');
    expect(await code(saveEntry(svc, session, base(), { opId: 'z', guard: locked }))).toBe('LOCKED');
  });

  it('global otomatik doldurma tercihi kasada saklanir', async () => {
    const { svc, session } = await setup();
    await setAutoFillPreference(svc, session, false, { opId: 'pref' });
    expect((await svc.read(session)).payload.preferences.autoFillEnabled).toBe(false);
  });
});

describe('form dogrulama ve kapsam metni', () => {
  const ok = { title: 'T', username: '', password: null as string | null, notes: '', tags: [] as string[], scopes: [{ type: 'CORPORATE_INNOVA' as const }] };
  it('sinirlar', () => {
    expect(validateEntryFields(ok, false)).toEqual([]);
    expect(validateEntryFields({ ...ok, title: 'a'.repeat(257) }, false)[0]).toEqual({ field: 'title', code: 'TOO_LONG' });
    expect(validateEntryFields({ ...ok, notes: 'n'.repeat(16385) }, false)[0]).toEqual({ field: 'notes', code: 'TOO_LONG' });
    expect(validateEntryFields({ ...ok, tags: Array(17).fill('t') }, false)[0]).toEqual({ field: 'tags', code: 'TOO_MANY' });
    expect(validateEntryFields({ ...ok, tags: [''] }, false)[0]).toEqual({ field: 'tags.0', code: 'REQUIRED' });
    expect(validateEntryFields({ ...ok, scopes: Array(33).fill({ type: 'CORPORATE_INNOVA' }) }, false)[0]).toEqual({ field: 'scopes', code: 'TOO_MANY' });
    expect(validateEntryFields({ ...ok, title: 'x\ud800' }, false)[0]).toEqual({ field: 'title', code: 'INVALID' });
    expect(validateEntryFields({ ...ok, scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://10.0.0.1' }] }, false)[0]).toEqual({ field: 'scopes.0', code: 'UNSUPPORTED_HOST' });
    expect(validateEntryFields({ ...ok, scopes: [{ type: 'EXACT_ORIGIN', origin: 'http://a.ornek.com' }] }, false)[0]).toEqual({ field: 'scopes.0', code: 'INVALID' });
    expect(validateEntryFields({ ...ok, scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://A.ornek.com' }] }, false)[0]).toEqual({ field: 'scopes.0', code: 'INVALID' }); // canonical degil
  });

  it('kullanici adresinden kapsam: sema eklenir, query/fragment atilir, desteklenmeyen hostlar reddedilir', () => {
    expect(scopeFromUrlText('EXACT_ORIGIN', 'uygulama.ornek.com/giris?x=1#y')).toEqual({ ok: true, scope: { type: 'EXACT_ORIGIN', origin: 'https://uygulama.ornek.com' } });
    expect(scopeFromUrlText('EXACT_PATH', 'https://uygulama.ornek.com/giris?x=1')).toEqual({ ok: true, scope: { type: 'EXACT_PATH', origin: 'https://uygulama.ornek.com', pathname: '/giris' } });
    expect(scopeFromUrlText('EXACT_PATH', 'https://a.ornek.com/x/../y')).toEqual({ ok: true, scope: { type: 'EXACT_PATH', origin: 'https://a.ornek.com', pathname: '/y' } });
    expect(scopeFromUrlText('EXACT_ORIGIN', 'a.ornek.com:8443', 'servis')).toEqual({ ok: true, scope: { type: 'EXACT_ORIGIN', origin: 'https://a.ornek.com:8443', usernameOverride: 'servis' } });
    for (const bad of ['http://a.ornek.com', 'https://127.0.0.1', 'https://*.ornek.com', 'https://u:p@a.ornek.com', '']) expect(scopeFromUrlText('EXACT_ORIGIN', bad).ok, bad).toBe(false);
    expect(scopeFromUrlText('EXACT_ORIGIN', '10.0.0.1')).toEqual({ ok: false, code: 'UNSUPPORTED_HOST' });
  });
});

// ---- Kurulum (ana parola core'a gelmez) ----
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

describe('A109 kurulum akisi (core)', () => {
  async function env() {
    const repo = await VaultRepository.open(new IDBFactory());
    const { p, st } = platform();
    const sm = new SessionManager(p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    return { repo, sm, st, svc: new UnlockService(repo, sm) };
  }
  const kekFor = async (master: string, saltB64: string) => b64enc(await fastKdf.derive(master.normalize('NFC'), b64decStrict(saltB64)));

  it('begin -> KEK -> complete: kasa olusur, oturum acilir, ayni ana parola ile yeniden acilir', async () => {
    const { repo, sm, svc } = await env();
    const b = await svc.beginSetup('ui');
    if (!b.ok) throw new Error('begin');
    const r = await svc.completeSetup(b.attemptId, await kekFor(MASTER, b.salt));
    expect(r.ok).toBe(true);
    expect((await sm.status()).state).toBe('UNLOCKED');
    const cur = (await repo.readCurrent())!;
    expect((await openVault(cur.bytes, MASTER, fastKdf)).payload.entries).toEqual([]);
  });

  it('kasa varken kurulum baslamaz (CONFLICT); eski/iptal deneme kasa yaratmaz; kisa KEK reddedilir', async () => {
    const { repo, sm, svc } = await env();
    const b = await svc.beginSetup('ui');
    if (!b.ok) throw new Error('begin');
    await sm.lock('MANUAL'); // kullanici vazgecti / kilit
    expect(await svc.completeSetup(b.attemptId, await kekFor(MASTER, b.salt))).toEqual({ ok: false, code: 'STALE_ATTEMPT' });
    expect((await repo.inspect()).state).toBe('EMPTY');

    const b2 = await svc.beginSetup('ui');
    if (!b2.ok) throw new Error('begin');
    expect((await svc.completeSetup(b2.attemptId, b64enc(new Uint8Array(16)))).ok).toBe(false);
    expect((await repo.inspect()).state).toBe('EMPTY');

    const b3 = await svc.beginSetup('ui');
    if (!b3.ok) throw new Error('begin');
    expect((await svc.completeSetup(b3.attemptId, await kekFor(MASTER, b3.salt))).ok).toBe(true);
    expect(await svc.beginSetup('ui')).toEqual({ ok: false, code: 'CONFLICT' });
  });

  it('iki UI cakisirsa yalniz sonuncu deneme kasa olusturur', async () => {
    const { repo, svc } = await env();
    const a = await svc.beginSetup('ui-A');
    const b = await svc.beginSetup('ui-B');
    if (!a.ok || !b.ok) throw new Error('begin');
    expect((await svc.completeSetup(a.attemptId, await kekFor(MASTER, a.salt))).ok).toBe(false);
    expect((await repo.inspect()).state).toBe('EMPTY');
    expect((await svc.completeSetup(b.attemptId, await kekFor(MASTER, b.salt))).ok).toBe(true);
  });
});
