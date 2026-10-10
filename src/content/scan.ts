import { autocompleteKind, disqualifier, type FieldHints } from '../domain/field-rules';
import type { Step } from '../core/fill';

/**
 * §10.2/§10.3: form kesfi. Yalniz ekleme/degisen alt agaclar taranir; open shadow root'a girilir, closed root'a girilmez.
 * Gorunurluk kontrolu sihirli bir guvenlik yontemi degildir; fill oncesi yenilenir.
 */

export interface Candidate {
  username: HTMLInputElement | null;
  password: HTMLInputElement | null;
  form: HTMLFormElement | null;
  step: Step;
  /** Core'a bildirilecek form hedefleri: form.action ve secili submit formaction */
  actions: string[];
  /** Belirsizse (kucuk/offscreen/overlay) otomatik doldurma yerine kullanici secimi gerekir. */
  ambiguous: boolean;
}

const MIN_BOX = 8; // px: bundan kucuk alanlar yaniltici sayilir
// F11/PROD-039: tarama butcesi — tek turda gezilen node siniri; saldirganin her mutation'inda tam belge dongusu yok
export const SCAN_NODE_BUDGET = 1500;

export function hintsOf(el: HTMLInputElement): FieldHints {
  return {
    type: el.type, name: el.name, id: el.id, placeholder: el.placeholder, ariaLabel: el.getAttribute('aria-label'),
    inputMode: el.inputMode || el.getAttribute('inputmode'), autocomplete: el.getAttribute('autocomplete'),
    maxLength: el.maxLength > 0 ? el.maxLength : null,
  };
}

/** Gorunur, etkin, anlamli kutulu ve gorunum alani icindeki alan. */
export function isUsable(el: HTMLInputElement, win: Window = window): boolean {
  if (!el.isConnected || el.disabled || el.readOnly || el.hasAttribute('inert') || el.closest('[inert]')) return false;
  const cs = win.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse' || parseFloat(cs.opacity) === 0) return false;
  for (let p: Element | null = el.parentElement; p; p = p.parentElement) {
    const ps = win.getComputedStyle(p);
    if (ps.display === 'none' || ps.visibility === 'hidden' || parseFloat(ps.opacity) === 0) return false;
  }
  const r = el.getBoundingClientRect();
  if (r.width < MIN_BOX || r.height < MIN_BOX) return false;
  const vw = win.innerWidth || document.documentElement.clientWidth;
  const vh = win.innerHeight || document.documentElement.clientHeight;
  if (r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) return false; // gorunum alani disi
  return true;
}

/** Document ve acik shadow root'lar icindeki input'lari dolasir. closed root'a girilemez (gizlilik siniri asilmaz).
 *  F11: butce asilirsa tarama durur (sinirli; sonsuz tam-belge dongusu yok). */
export function* allInputs(root: ParentNode, depth = 0): Generator<HTMLInputElement> {
  if (depth > 6) return;
  let n = 0;
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (++n > SCAN_NODE_BUDGET) return; // butce: buyuk sayfada sinirli tarama
    if (el instanceof HTMLInputElement) yield el;
    const sr = (el as Element).shadowRoot; // yalniz open root dondurur
    if (sr) yield* allInputs(sr, depth + 1);
  }
}

export function isUsernameField(el: HTMLInputElement): boolean {
  if (!['text', 'email', 'tel', ''].includes(el.type) && el.type !== 'text') return false;
  const ac = autocompleteKind(el.getAttribute('autocomplete'));
  if (ac === 'username') return true;
  if (disqualifier(hintsOf(el)) !== null) return false;
  return /user|login|email|mail|kullan|hesap|account|id\b/i.test([el.name, el.id, el.placeholder, el.getAttribute('aria-label')].filter(Boolean).join(' ')) || ac === null;
}

function actionsOf(form: HTMLFormElement | null): string[] {
  if (!form) return [];
  const out = [form.getAttribute('action') === null ? '' : form.action];
  const submit = form.querySelector<HTMLButtonElement | HTMLInputElement>('button[type="submit"][formaction], input[type="submit"][formaction], button:not([type])[formaction]');
  if (submit) out.push(submit.formAction);
  return out;
}

/**
 * Sayfadaki en iyi login adayini dondurur (yoksa null).
 *  - password input (uygun, new-password/OTP/confirm degil) + ayni formdaki/yakindaki kullanici adi => 'both'
 *  - yalniz kullanici adi (parola alani yok, formda baska parola yok) => 'username' (iki adimli login 1. adim)
 *  - yalniz parola (kullanici adi alani yok) => 'password' (iki adimli login 2. adim)
 */
export function findLoginCandidate(root: ParentNode = document): Candidate | null {
  const inputs = [...allInputs(root)];
  const pwds = inputs.filter((e) => e.type === 'password');
  const good = pwds.filter((e) => disqualifier(hintsOf(e)) === null);
  const visibleGood = good.filter((e) => isUsable(e));

  // kayit/parola degistirme ekrani: new-password veya birden fazla parola alani => mevcut parola ile doldurma yok
  if (pwds.some((e) => disqualifier(hintsOf(e)) === 'NEW_PASSWORD' || disqualifier(hintsOf(e)) === 'CONFIRM')) return null;
  if (visibleGood.length > 1) return null; // belirsiz: eski/yeni parola tahmini yapilmaz

  if (visibleGood.length === 1) {
    const pw = visibleGood[0]!;
    const form = pw.form;
    const scope: HTMLInputElement[] = form ? inputs.filter((e) => e.form === form) : inputs;
    const users = scope.filter((e) => e !== pw && isUsernameField(e) && isUsable(e));
    const user = users.length ? users[users.length - 1]! : null;
    const ambiguous = users.length > 1;
    return { username: user, password: pw, form, step: user ? 'both' : 'password', actions: actionsOf(form), ambiguous };
  }

  if (pwds.length === 0) {
    const users = inputs.filter((e) => isUsernameField(e) && isUsable(e));
    // yalniz kullanici adi: gercek login semantigi gerekir (autocomplete=username ya da tek alanli form)
    const strong = users.filter((e) => autocompleteKind(e.getAttribute('autocomplete')) === 'username');
    if (strong.length === 1) return { username: strong[0]!, password: null, form: strong[0]!.form, step: 'username', actions: actionsOf(strong[0]!.form), ambiguous: false };
  }
  return null;
}
