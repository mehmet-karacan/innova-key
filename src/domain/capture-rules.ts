import type { Candidate } from './matcher';
import type { Entry } from '../vault/schema';

/**
 * §11.1: yakalanan giris bilgisinden kaydetme/guncelleme onerisi uretir. Saf mantik.
 * Ilke: yanlis kaydin uzerine kendiliginden yazilmaz; belirsizse kullanici hedefi secer; ayni parolada gereksiz degisim onerilmez;
 * new-password / degistirme formlari eski login parolasini sessizce ezmez (acik hedef secimi gerekir).
 */

export type CaptureKind = 'LOGIN' | 'NEW';
export type PlanMode = 'NONE' | 'CREATE' | 'UPDATE' | 'CHANGE';

export interface Captured {
  kind: CaptureKind;
  username: string;
  password: string;
}

export interface PlanTarget {
  entryId: string;
  title: string;
  username: string;
  /** Birden cok siteyle paylasilan kayit (ortak kurumsal veya cok kapsamli): guncelleme tum bu sitelerde parolayi degistirir. */
  shared: boolean;
}

export interface Plan {
  mode: PlanMode;
  /** Kullanici secebilecegi mevcut kayitlar (UPDATE/CHANGE icin zorunlu, CREATE icin alternatif). */
  targets: PlanTarget[];
  /** Yalniz tek ve kesin eslesmede onceden isaretlenir; yine de kullanici onayi gerekir. */
  preselect?: string;
  reason: 'NO_MATCH' | 'NEW_ACCOUNT' | 'SAME_PASSWORD' | 'PASSWORD_CHANGED' | 'AMBIGUOUS_TARGET' | 'NEW_PASSWORD_FORM' | 'NO_USERNAME';
}

const isShared = (e: Entry): boolean => e.scopes.length > 1 || e.scopes.some((s) => s.type === 'CORPORATE_INNOVA');

export function planCapture(entries: readonly Entry[], eligible: readonly Candidate[], c: Captured): Plan {
  const byId = new Map(entries.map((e) => [e.id, e] as const));
  // Yalniz bu sayfanin kapsamina uyan kayitlar (core eslestiriciden verir); eslesen kayit yoksa bos
  const targets: PlanTarget[] = [];
  for (const cand of eligible) {
    const e = byId.get(cand.entryId);
    if (e) targets.push({ entryId: e.id, title: e.title, username: cand.username, shared: isShared(e) });
  }
  const same = targets.filter((t) => t.username === c.username && c.username !== '');

  // Yeni parola / parola degistirme formu: asla otomatik hedef yok
  if (c.kind === 'NEW') {
    const pre = same.length === 1 ? same[0]!.entryId : undefined;
    return { mode: 'CHANGE', targets, ...(pre ? { preselect: pre } : {}), reason: 'NEW_PASSWORD_FORM' };
  }
  // Kullanici adi yoksa (parola-yalniz adim) hangi hesap oldugu bilinemez
  if (c.username === '') return { mode: 'CHANGE', targets, reason: 'NO_USERNAME' };

  if (same.length === 1) {
    const t = same[0]!;
    const e = byId.get(t.entryId)!;
    if (e.password === c.password) return { mode: 'NONE', targets: [t], reason: 'SAME_PASSWORD' }; // gereksiz guncelleme onerilmez
    return { mode: 'UPDATE', targets: [t], preselect: t.entryId, reason: 'PASSWORD_CHANGED' };
  }
  if (same.length > 1) return { mode: 'UPDATE', targets: same, reason: 'AMBIGUOUS_TARGET' }; // hedef secimi zorunlu
  // Ayni kullanici adli kayit yok: yeni hesap; mevcutlar yalniz alternatif olarak sunulur (ortak kayit hesaba donusturulmez)
  return { mode: 'CREATE', targets, reason: targets.length ? 'NEW_ACCOUNT' : 'NO_MATCH' };
}
