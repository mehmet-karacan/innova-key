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
  // Tercih tohumu YARISI (w09d flaky kok nedeni): ilk popup/vault render'i seed'den ONCE olabilir;
  // SW evaluate'i SW modul yuklenmeden calisirsa seed KAYBOLUR ve UI tarayici diliyle (EN) acilir.
  // Cozum: seed'i sonuca bagli yeniden dene (uiPrefs yazilana ya da butce dolana kadar); tercih VARSA ezilmez.
  const seed = async (w) => {
    if (!w.url().startsWith('chrome-extension://')) return;
    for (let i = 0; i < 40; i++) {
      try {
        const written = await w.evaluate(async () => {
          const cur = (await chrome.storage.local.get('uiPrefs'))['uiPrefs'];
          if (cur) return true;
          await chrome.storage.local.set({ uiPrefs: { lang: 'tr', theme: 'system' } });
          return true;
        });
        if (written) return;
      } catch { /* SW henuz hazir degil: yeniden dene */ }
      await new Promise((r) => setTimeout(r, 150));
    }
  };
  ctx.on('serviceworker', seed);
  for (const w of ctx.serviceWorkers()) void seed(w);
  return ctx;
};
