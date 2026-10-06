/**
 * Arayuz dili. Kaynak metinler Turkcedir; Ingilizce secildiginde sayfadaki metin dugumleri ve erisilebilirlik/yer tutucu ozellikleri
 * sozlukten (i18n-en.ts) cevrilir. Turkce modda hicbir sey degismez. Dil degisimi tercihi kaydedip sayfayi yeniden yukler.
 * Cevrilmeyen (sozlukte olmayan) metin Turkce kalir; "ceviri yok" diye metin uydurulmaz.
 */
import { EN, EN_PATTERNS } from './i18n-en';
import type { Lang } from './prefs';

let active: Lang = 'tr';
export const currentLang = (): Lang => active;
export const currentLocale = (): string => (active === 'en' ? 'en-US' : 'tr-TR');

const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'] as const;

export function translate(text: string, lang: Lang = active): string {
  if (lang !== 'en') return text;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
  const core = m?.[2] ?? text;
  if (!core) return text;
  const direct = EN[core];
  if (direct !== undefined) return `${m![1]}${direct}${m![3]}`;
  for (const [re, fn] of EN_PATTERNS) {
    const r = re.exec(core);
    if (r) return `${m![1]}${fn(r)}${m![3]}`;
  }
  return text;
}

function node(n: Node): void {
  if (n.nodeType === Node.TEXT_NODE) {
    if (n.parentElement?.closest('[translate="no"]')) return; // kullanici verisi (baslik, kullanici adi, not) cevrilmez
    const v = n.nodeValue ?? '';
    const t = translate(v);
    if (t !== v) n.nodeValue = t;
    return;
  }
  if (n.nodeType !== Node.ELEMENT_NODE) return;
  const el = n as Element;
  if (el.closest('[translate="no"]')) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (v) {
      const t = translate(v);
      if (t !== v) el.setAttribute(a, t);
    }
  }
  for (const c of Array.from(el.childNodes)) node(c);
}

/** document.title ayni degerle yeniden yazilsa bile degisim olayi uretir: yalniz farkliysa yaz (sonsuz dongu olmasin). */
function syncTitle(): void {
  const t = translate(document.title);
  if (t !== document.title) document.title = t;
}

export function initI18n(lang: Lang): void {
  active = lang;
  document.documentElement.lang = lang;
  if (lang !== 'en') return;
  const run = () => {
    syncTitle();
    node(document.documentElement);
  };
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(node);
      else if (r.type === 'characterData') node(r.target);
      else if (r.type === 'attributes') node(r.target);
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
  new MutationObserver(syncTitle).observe(document.querySelector('title') ?? document.head, { subtree: true, childList: true, characterData: true });
}
