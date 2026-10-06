import { DEFAULT_OPTIONS, estimateBits, GeneratorError, type GeneratorOptions, generatePassword, MAX_LENGTH, MIN_LENGTH } from '../domain/generator';
import { announce, field, h, uid } from './dom';

export interface GeneratorPanel {
  el: HTMLElement;
  /** Panelde acikca uretilen son deger (kayit parolasini kendiliginden degistirmez) */
  value: () => string;
  clear: () => void;
}

/**
 * Parola uretici: uzunluk/karakter kumeleri, CSPRNG sonuc, "Yeni deger uret" ve "Bu degeri kullan" acik kullanici eylemleridir.
 * Uretilen deger ag/log/gecmise gitmez; aria-live alanina yazilmaz (yalniz kullanici ele aldiginda okunur).
 */
export function generatorPanel(opts: { onUse?: (pw: string) => void; copyBlockedReason?: string | null; onCopy?: (pw: string) => void; hideTitle?: boolean } = {}): GeneratorPanel {
  const cfg: GeneratorOptions = { ...DEFAULT_OPTIONS };
  let current = '';

  const len = h('input', { type: 'number', min: MIN_LENGTH, max: MAX_LENGTH, value: cfg.length, inputmode: 'numeric' });
  const lenF = field(`Uzunluk (${MIN_LENGTH}–${MAX_LENGTH})`, len);
  const out = h('input', { type: 'text', readonly: true, class: 'pw-box', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Üretilen parola (yalnızca siz görürsünüz)', value: '' });
  const bits = h('p', { class: 'hint' });
  const box = (key: 'lower' | 'upper' | 'digits' | 'symbols', label: string) => {
    const id = uid('cb');
    const cb = h('input', { type: 'checkbox', id, checked: cfg[key] });
    cb.addEventListener('change', () => {
      cfg[key] = cb.checked;
      refreshBits();
    });
    return h('label', { for: id, class: 'check' }, cb, label);
  };
  const ambiguous = h('input', { type: 'checkbox', id: uid('cb') });
  ambiguous.addEventListener('change', () => {
    cfg.excludeAmbiguous = ambiguous.checked;
    refreshBits();
  });
  const err = h('div', { class: 'error', role: 'alert', hidden: true });

  function readLength(): number | null {
    const n = Number(len.value);
    if (!Number.isInteger(n) || n < MIN_LENGTH || n > MAX_LENGTH) {
      lenF.setError(`Uzunluk ${MIN_LENGTH} ile ${MAX_LENGTH} arasında olmalı.`);
      return null;
    }
    lenF.setError(null);
    cfg.length = n;
    return n;
  }
  function refreshBits() {
    if (readLength() === null) return;
    bits.textContent = `Tahmini güç: yaklaşık ${estimateBits(cfg)} bit (çevrimdışı hesap; bir güvenlik garantisi değildir).`;
  }
  len.addEventListener('input', refreshBits);

  const gen = h('button', { type: 'button', class: 'primary' }, 'Yeni Parola Üret');
  gen.addEventListener('click', () => {
    err.hidden = true;
    if (readLength() === null) return;
    try {
      current = generatePassword(cfg);
      out.value = current;
      announce('Yeni parola üretildi.'); // değer duyurulmaz
    } catch (e) {
      err.hidden = false;
      err.textContent = e instanceof GeneratorError && e.code === 'NO_SET' ? 'En az bir karakter kümesi seçin.' : 'Parola üretilemedi.';
    }
  });
  const use = opts.onUse ? h('button', { type: 'button' }, 'Bu Parolayı Kullan') : null;
  use?.addEventListener('click', () => {
    if (!current) return announce('Önce bir değer üretin.');
    opts.onUse?.(current);
    announce('Üretilen değer parola alanına yerleştirildi.');
    return undefined;
  });
  const copy = h('button', { type: 'button', disabled: opts.copyBlockedReason ? true : undefined, 'aria-describedby': opts.copyBlockedReason ? 'gen-copy-neden' : undefined }, 'Kopyala');
  copy.addEventListener('click', () => {
    if (!current) return announce('Önce bir değer üretin.');
    opts.onCopy?.(current);
    return undefined;
  });

  const el = h('section', { class: 'card stack', 'aria-label': 'Parola Üretici' },
    opts.hideTitle ? null : h('h3', {}, 'Parola Üretici'),
    lenF.wrap,
    h('fieldset', {}, h('legend', {}, 'Karakter Kümeleri'), box('lower', 'Küçük harf (a–z)'), box('upper', 'Büyük harf (A–Z)'), box('digits', 'Rakam (0–9)'), box('symbols', 'Sembol (!@#…)'),
      h('label', { class: 'check', for: ambiguous.id }, ambiguous, 'Karıştırılan karakterleri çıkar (I l 1 O 0 o)')),
    h('div', { class: 'field' }, h('label', { for: 'gen-out' }, 'Üretilen Parola'), Object.assign(out, { id: 'gen-out' })),
    bits, err,
    h('div', { class: 'row' }, gen, use, opts.onCopy ? copy : null),
    opts.copyBlockedReason ? h('p', { id: 'gen-copy-neden', class: 'hint' }, opts.copyBlockedReason) : null,
    h('p', { class: 'hint' }, 'Değer yalnızca bu cihazda üretilir; ağa gönderilmez, kaydedilmez ve siz "Bu Parolayı Kullan" demedikçe hiçbir parolayı değiştirmez.'),
  );
  refreshBits();
  return { el, value: () => current, clear: () => { current = ''; out.value = ''; } };
}
