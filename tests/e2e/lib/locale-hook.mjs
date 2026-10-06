// e2e on yuklemesi: arayuz dili test sirasinda Turkce olur (Turkce metinler beklenir). Arayuz dili normalde tarayici dilinden secilir;
// testlerde tarayici dilini degistirmek ("--lang" bayragi) Edge'de pencere odagini bozup otomatik doldurma testlerini kararsizlastirdi ve
// popup (ham CDP hedefi) Playwright'in "locale" ayarini gormez. Bu yuzden uzanti arka plani acilir acilmaz arayuz tercihi acikca Turkce yazilir.
// Dil destegi testi (w12) varsayilan dil secimini sinadigi icin tercih YAZILMAZ; onun yerine tarayici yerel ayari Turkce ayarlanir.
// Test mantigini degistirmez; uretim kodunda test kancasi yoktur.
import { chromium } from '@playwright/test';

const orig = chromium.launchPersistentContext.bind(chromium);
const detectionSpike = /w12-spike/.test(process.argv[1] ?? '');
const locale = process.env['INNOVA_E2E_LOCALE'] ?? 'tr-TR';

chromium.launchPersistentContext = async (userDataDir, options = {}) => {
  if (detectionSpike) return orig(userDataDir, { ...options, locale: options.locale ?? locale });
  const ctx = await orig(userDataDir, options);
  const seed = async (w) => {
    if (!w.url().startsWith('chrome-extension://')) return;
    try {
      await w.evaluate(async () => {
        const cur = (await chrome.storage.local.get('uiPrefs'))['uiPrefs'];
        if (!cur) await chrome.storage.local.set({ uiPrefs: { lang: 'tr', theme: 'system' } });
      });
    } catch { /* arka plan henuz hazir degilse sonraki olayda denenir */ }
  };
  ctx.on('serviceworker', seed);
  for (const w of ctx.serviceWorkers()) void seed(w);
  return ctx;
};
