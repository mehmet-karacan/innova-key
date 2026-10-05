import { formActionAllowed } from '../domain/fill-rules';
import { hintsOf, isUsable, type Candidate } from './scan';
import { disqualifier } from '../domain/field-rules';

/**
 * Doldurma: isolated world'de, React gibi controlled input'larda calisan native value setter + input/change olaylari.
 * MAIN world, eval ve sayfa betigi enjeksiyonu yoktur. Doldurulan input'u sayfa betigi OKUYABILIR; bu bir sinirdir (A096).
 */

const touched = new WeakSet<HTMLInputElement>();

/** Kullanici elle yazdiysa isaretle (yalniz guvenilir olaylar). Sayfa betigi sahte olay gonderse de isTrusted=false. */
export function watchUserEdits(root: Document = document): void {
  root.addEventListener('input', (e) => {
    if (e.isTrusted && e.target instanceof HTMLInputElement) touched.add(e.target);
  }, true);
}

function setNative(el: HTMLInputElement, value: string): void {
  const proto = Object.getPrototypeOf(el) as HTMLInputElement;
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value') ?? Object.getOwnPropertyDescriptor(proto, 'value');
  if (desc?.set) desc.set.call(el, value);
  else el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

export type ApplyCode = 'OK' | 'NOTHING' | 'DETACHED' | 'NOT_USABLE' | 'ACTION_BLOCKED' | 'ORIGIN_CHANGED' | 'PREFILLED' | 'AMBIGUOUS';

export interface Secrets {
  step: 'both' | 'username' | 'password';
  username?: string | undefined;
  password?: string | undefined;
  overwrite: boolean;
}

/**
 * Teslimden hemen once son kontrol: DOM baglantisi, sayfa adresi, alan kimligi/gorunurlugu, form action, siniflandirma.
 * Dolu veya kullanicinin degistirdigi alanlar otomatik modda ezilmez (A088).
 */
export function applyFill(c: Candidate, s: Secrets, expectedOrigin: string, win: Window = window): { code: ApplyCode; filled: number } {
  if (win.location.origin !== expectedOrigin) return { code: 'ORIGIN_CHANGED', filled: 0 };
  if (c.ambiguous && !s.overwrite) return { code: 'AMBIGUOUS', filled: 0 };
  const fields: Array<[HTMLInputElement, string]> = [];
  if ((s.step === 'both' || s.step === 'username') && c.username && s.username !== undefined) fields.push([c.username, s.username]);
  if ((s.step === 'both' || s.step === 'password') && c.password && s.password !== undefined) fields.push([c.password, s.password]);
  if (fields.length === 0) return { code: 'NOTHING', filled: 0 };

  for (const [el] of fields) {
    if (!el.isConnected) return { code: 'DETACHED', filled: 0 };
    if (!isUsable(el, win)) return { code: 'NOT_USABLE', filled: 0 };
    const dq = disqualifier(hintsOf(el));
    if (dq !== null && dq !== undefined && !(el.type === 'password' && dq === null)) return { code: 'NOT_USABLE', filled: 0 };
  }
  for (const a of c.form ? [c.form.getAttribute('action') === null ? '' : c.form.action] : []) {
    if (!formActionAllowed(a, win.location.href)) return { code: 'ACTION_BLOCKED', filled: 0 };
  }
  if (c.form) {
    const submit = c.form.querySelector<HTMLButtonElement | HTMLInputElement>('button[formaction], input[formaction]');
    if (submit && !formActionAllowed(submit.formAction, win.location.href)) return { code: 'ACTION_BLOCKED', filled: 0 };
  }
  if (!s.overwrite) {
    for (const [el, v] of fields) if ((el.value !== '' && el.value !== v) || (touched.has(el) && el.value !== v)) return { code: 'PREFILLED', filled: 0 };
  }
  let n = 0;
  for (const [el, v] of fields) {
    if (el.value !== v) setNative(el, v);
    n++;
  }
  return { code: 'OK', filled: n };
}
