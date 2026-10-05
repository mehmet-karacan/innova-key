import { describe, expect, it } from 'vitest';
import { planCapture } from '../../src/domain/capture-rules';
import type { Candidate } from '../../src/domain/matcher';
import type { Entry, Scope } from '../../src/vault/schema';
import { entry } from '../helpers';

const O = (origin: string): Scope => ({ type: 'EXACT_ORIGIN', origin });
const elig = (e: Entry, username = e.username): Candidate => ({ entryId: e.id, title: e.title, tier: 'EXACT_ORIGIN', username, scopeRevision: e.scopeRevision, entryAutoFill: e.autoFillEnabled });
const ORIGIN = 'https://app.ornek.com';

describe('A097/A098/A099 kaydetme-guncelleme karari', () => {
  it('eslesen kayit yok: CREATE', () => {
    const p = planCapture([], [], { kind: 'LOGIN', username: 'ali', password: 'P1' });
    expect(p).toMatchObject({ mode: 'CREATE', reason: 'NO_MATCH', targets: [] });
  });

  it('ayni kullanici adi + ayni parola: oneri YOK (gereksiz degisim yok)', () => {
    const e = entry({ username: 'ali', password: 'P1', scopes: [O(ORIGIN)] });
    expect(planCapture([e], [elig(e)], { kind: 'LOGIN', username: 'ali', password: 'P1' }).mode).toBe('NONE');
  });

  it('ayni kullanici adi + degisen parola: UPDATE, hedef net ve onceden isaretli', () => {
    const e = entry({ title: 'Hesap', username: 'ali', password: 'ESKI', scopes: [O(ORIGIN)] });
    const p = planCapture([e], [elig(e)], { kind: 'LOGIN', username: 'ali', password: 'YENI' });
    expect(p).toMatchObject({ mode: 'UPDATE', reason: 'PASSWORD_CHANGED', preselect: e.id });
    expect(p.targets).toEqual([{ entryId: e.id, title: 'Hesap', username: 'ali', shared: false }]);
  });

  it('farkli kullanici adi: yeni hesap (CREATE); mevcut kayit uzerine yazilmaz, yalniz alternatif olarak listelenir', () => {
    const e = entry({ username: 'ali', password: 'P1', scopes: [O(ORIGIN)] });
    const p = planCapture([e], [elig(e)], { kind: 'LOGIN', username: 'veli', password: 'P2' });
    expect(p.mode).toBe('CREATE');
    expect(p.reason).toBe('NEW_ACCOUNT');
    expect(p.preselect).toBeUndefined();
    expect(p.targets.map((t) => t.entryId)).toEqual([e.id]);
  });

  it('A099 ayni kullanici adli birden cok kayit: hedef secimi zorunlu, onceden isaret yok', () => {
    const a = entry({ title: 'A', username: 'ali', password: 'x', scopes: [O(ORIGIN)] });
    const b = entry({ title: 'B', username: 'ali', password: 'y', scopes: [O(ORIGIN)] });
    const p = planCapture([a, b], [elig(a), elig(b)], { kind: 'LOGIN', username: 'ali', password: 'z' });
    expect(p).toMatchObject({ mode: 'UPDATE', reason: 'AMBIGUOUS_TARGET' });
    expect(p.preselect).toBeUndefined();
    expect(p.targets).toHaveLength(2);
  });

  it('A099 ortak kurumsal kayit "shared" isaretlenir (guncelleme tum alanlari etkiler uyarisi icin)', () => {
    const corp = entry({ username: 'servis', password: 'eski', scopes: [{ type: 'CORPORATE_INNOVA' }] });
    const p = planCapture([corp], [elig(corp)], { kind: 'LOGIN', username: 'servis', password: 'yeni' });
    expect(p.targets[0]!.shared).toBe(true);
    const multi = entry({ username: 'm', password: 'a', scopes: [O(ORIGIN), O('https://b.ornek.com')] });
    expect(planCapture([multi], [elig(multi)], { kind: 'LOGIN', username: 'm', password: 'b' }).targets[0]!.shared).toBe(true);
  });

  it('kullanici adi karsilastirmasi birebir (buyuk/kucuk harf ve bosluk korunur)', () => {
    const e = entry({ username: 'Ali', password: 'P1', scopes: [O(ORIGIN)] });
    expect(planCapture([e], [elig(e)], { kind: 'LOGIN', username: 'ali', password: 'P2' }).mode).toBe('CREATE');
    expect(planCapture([e], [elig(e)], { kind: 'LOGIN', username: 'Ali ', password: 'P2' }).mode).toBe('CREATE');
  });

  it('kapsam/istisna: oneri hedefi eslestiricinin gorunen kullanici adini (usernameOverride) kullanir', () => {
    const e = entry({ username: 'genel', password: 'a', scopes: [{ type: 'EXACT_ORIGIN', origin: ORIGIN, usernameOverride: 'ozel' }] });
    expect(planCapture([e], [elig(e, 'ozel')], { kind: 'LOGIN', username: 'ozel', password: 'b' })).toMatchObject({ mode: 'UPDATE', preselect: e.id });
    expect(planCapture([e], [elig(e, 'ozel')], { kind: 'LOGIN', username: 'genel', password: 'b' }).mode).toBe('CREATE');
  });
});

describe('A105 yeni parola / OTP / kullanici adi yok', () => {
  it('new-password formu asla otomatik UPDATE degildir; tek kullanici adi eslesmesinde bile yalniz onceden isaretlenir', () => {
    const e = entry({ username: 'ali', password: 'ESKI', scopes: [O(ORIGIN)] });
    const p = planCapture([e], [elig(e)], { kind: 'NEW', username: 'ali', password: 'YENI' });
    expect(p.mode).toBe('CHANGE');
    expect(p.reason).toBe('NEW_PASSWORD_FORM');
    expect(p.preselect).toBe(e.id);
    const none = planCapture([e], [elig(e)], { kind: 'NEW', username: 'baska', password: 'YENI' });
    expect(none.mode).toBe('CHANGE');
    expect(none.preselect).toBeUndefined();
    expect(planCapture([], [], { kind: 'NEW', username: '', password: 'YENI' }).mode).toBe('CHANGE');
  });

  it('new-password ayni parolayla bile NONE olmaz (acik secim akisi)', () => {
    const e = entry({ username: 'ali', password: 'AYNI', scopes: [O(ORIGIN)] });
    expect(planCapture([e], [elig(e)], { kind: 'NEW', username: 'ali', password: 'AYNI' }).mode).toBe('CHANGE');
  });

  it('kullanici adi yoksa (parola-yalniz adim) hedef secimi gerekir', () => {
    const e = entry({ username: 'ali', password: 'P', scopes: [O(ORIGIN)] });
    const p = planCapture([e], [elig(e)], { kind: 'LOGIN', username: '', password: 'Q' });
    expect(p).toMatchObject({ mode: 'CHANGE', reason: 'NO_USERNAME' });
    expect(p.preselect).toBeUndefined();
  });
});
