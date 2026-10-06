/** Arayuz tercihleri (dil, tema): yalniz gorunum ayari; kasa verisi, parola veya anahtar icermez. chrome.storage.local'de tek anahtar. */
export type Lang = 'tr' | 'en';
export type Theme = 'system' | 'light' | 'dark';
export interface Prefs { lang: Lang; theme: Theme }

const KEY = 'uiPrefs';

/** Tarayici dili Turkce ise Turkce, aksi halde Ingilizce. */
export function detectLang(nav: { language?: string } = navigator): Lang {
  return (nav.language ?? 'tr').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function sanitizePrefs(raw: unknown, fallbackLang: Lang = detectLang()): Prefs {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    lang: o['lang'] === 'tr' || o['lang'] === 'en' ? o['lang'] : fallbackLang,
    theme: o['theme'] === 'light' || o['theme'] === 'dark' || o['theme'] === 'system' ? o['theme'] : 'system',
  };
}

export async function loadPrefs(): Promise<Prefs> {
  try {
    const r = await chrome.storage.local.get(KEY);
    return sanitizePrefs(r[KEY]);
  } catch {
    return sanitizePrefs(undefined);
  }
}

export async function savePrefs(p: Prefs): Promise<void> {
  try {
    await chrome.storage.local.set({ [KEY]: sanitizePrefs(p) });
  } catch { /* tercih kaydedilemezse oturum boyunca gecerli kalir */ }
}

/** Tema: sistem ise tarayici/isletim sistemi ayari izlenir (CSS prefers-color-scheme); acik/koyu sinifla zorlanir. */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement): void {
  root.classList.toggle('theme-light', theme === 'light');
  root.classList.toggle('theme-dark', theme === 'dark');
}
