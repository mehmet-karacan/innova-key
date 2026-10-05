import { autocompleteKind, disqualifier } from '../domain/field-rules';
import type { CaptureKind } from '../domain/capture-rules';
import { allInputs, hintsOf, isUsable, isUsernameField } from './scan';

/**
 * §11.1: kaydetme adayi okuma. Yalniz kullanici gonderme eyleminin hemen ardindan, o anda gorunen formdan okunur.
 * Surekli izleme, tus kaydi veya tum input'lari toplama yoktur. OTP alanlari asla okunmaz.
 */

export interface Captured {
  kind: CaptureKind;
  username: string;
  password: string;
}

const isNewPw = (el: HTMLInputElement) => {
  const dq = disqualifier(hintsOf(el));
  return autocompleteKind(el.getAttribute('autocomplete')) === 'new-password' || dq === 'NEW_PASSWORD';
};
const isConfirm = (el: HTMLInputElement) => disqualifier(hintsOf(el)) === 'CONFIRM';

export function readCapture(root: ParentNode = document): Captured | null {
  const inputs = [...allInputs(root)];
  const pwds = inputs.filter((e) => e.type === 'password' && isUsable(e));
  if (pwds.length === 0) return null; // OTP/arama vb. yalniz alan: yakalanmaz

  const newPw = pwds.filter((e) => isNewPw(e) || isConfirm(e));
  const scopeOf = (pw: HTMLInputElement) => (pw.form ? inputs.filter((e) => e.form === pw.form) : inputs);
  const userOf = (pw: HTMLInputElement): string => {
    const users = scopeOf(pw).filter((e) => e !== pw && e.type !== 'password' && isUsernameField(e) && isUsable(e));
    return users.length ? users[users.length - 1]!.value : '';
  };

  if (newPw.length > 0) {
    // Yeni parola / degistirme: yeni deger ve (varsa) tekrar alani ayni olmali; eski parola alani alinmaz
    const values = new Set(newPw.map((e) => e.value));
    const first = newPw[0]!;
    if (values.size !== 1 || first.value === '') return null;
    return { kind: 'NEW', username: userOf(first), password: first.value };
  }
  const good = pwds.filter((e) => disqualifier(hintsOf(e)) === null);
  if (good.length !== 1) return null; // birden cok parola alani: eski/yeni tahmini yapilmaz
  const pw = good[0]!;
  if (pw.value === '') return null;
  return { kind: 'LOGIN', username: userOf(pw), password: pw.value };
}
