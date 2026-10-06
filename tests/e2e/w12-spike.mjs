// W12: DIL (TR/EN, bayrakli menu, tarayici dilinden varsayilan), TEMA (Sistem/Acik/Koyu, kalicilik) ve DUYARLI YERLESIM (320-1100 px, yatay tasma yok).
// Yalniz sentetik veri; gercek siteye istek yok. Kasa kullanici verisi (kayit basligi "Sil") ceviriden etkilenmez.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, openPopup, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const M = 'W12-Dil-Tema-Ana-Parola-2026!!';
const root = mkdtempSync(join(tmpdir(), 'innova-w12-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; if (process.env['INNOVA_E2E_TRACE']) process.stderr.write(`${ok === true ? 'ok  ' : 'FAIL'} ${name}
`); };
const live = [];
const bg = (p) => p.evaluate(() => getComputedStyle(document.body).backgroundColor);
const widths = [320, 480, 768, 1100];
const overflow = (p) => p.evaluate(() => {
  const de = document.documentElement;
  return de.scrollWidth > de.clientWidth + 1 ? { sw: de.scrollWidth, cw: de.clientWidth } : null;
});

try {
  // ============ PROFIL 1: tarayici dili Turkce ============
  const ext = await prepareExt(root, 'T');
  const b = await launch({ channel, root, name: 'T', ext, appRoute: false });
  live.push(b);
  R.info.browser = b.version;
  const v = await vaultPage(b);
  await v.getByRole('heading', { name: 'İnnova Anahtar’a Hoş Geldiniz' }).waitFor({ timeout: 15000 });
  check('W12_tarayici_dili_turkce_ise_arayuz_turkce', (await v.evaluate(() => document.documentElement.lang)) === 'tr');
  check('W12_dil_dugmesinde_bayrak_ve_kod', (await v.locator('#lang-btn svg.flag').count()) === 1 && /TR/.test((await v.locator('#lang-btn').textContent()) ?? ''));
  check('W12_tema_varsayilan_sistem', /Sistem/.test((await v.locator('#theme-btn').textContent()) ?? ''));

  // kurulum
  const f = v.locator('#view form input');
  await f.nth(0).fill(M);
  await f.nth(1).fill(M);
  await v.locator('#ack').check();
  await v.getByRole('button', { name: 'Kasayı Oluştur' }).click();
  await waitVault(v);
  // kullanici verisi: kayit basligi bir arayuz sozcugu ("Sil")
  await v.locator('#btn-new').click();
  await v.getByLabel('Başlık', { exact: true }).fill('Sil');
  await v.getByLabel('Kullanıcı Adı', { exact: true }).fill('Kaydet');
  await v.getByLabel('Parola', { exact: true }).fill('W12-PAROLA-AAA111');
  await v.getByLabel('Site 1 adresi').fill('https://dil.example.org');
  await v.getByRole('button', { name: 'Kaydet', exact: true }).click();
  await v.waitForFunction(() => [...document.querySelectorAll('#entry-list li button')].some((x) => x.textContent.includes('Sil')), null, { timeout: 10000 });

  // ---- tema: Sistem -> Acik -> Koyu, kalicilik ----
  await v.emulateMedia({ colorScheme: 'dark' });
  await sleep(200);
  const sysDark = await bg(v);
  check('W12_tema_sistem_koyu_iken_koyu_gorunur', sysDark === 'rgb(11, 18, 32)', sysDark);
  await v.locator('#theme-btn').click();
  await sleep(200);
  check('W12_acik_secimi_sistem_koyu_olsa_da_acik', (await v.evaluate(() => document.documentElement.classList.contains('theme-light'))) && (await bg(v)) === 'rgb(243, 245, 249)', await bg(v));
  await v.locator('#theme-btn').click();
  await sleep(200);
  await v.emulateMedia({ colorScheme: 'light' });
  await sleep(200);
  check('W12_koyu_secimi_sistem_acik_olsa_da_koyu', (await v.evaluate(() => document.documentElement.classList.contains('theme-dark'))) && (await bg(v)) === 'rgb(11, 18, 32)', await bg(v));
  const stored = await (await b.sw()).evaluate(async () => (await chrome.storage.local.get('uiPrefs'))['uiPrefs']);
  check('W12_tema_tercihi_kaydedildi_yalniz_dil_ve_tema', stored?.theme === 'dark' && Object.keys(stored).sort().join() === 'lang,theme', stored);
  await v.reload();
  await waitVault(v).catch(() => undefined);
  check('W12_tema_yeniden_acilista_korunur', (await v.evaluate(() => document.documentElement.classList.contains('theme-dark'))) && (await bg(v)) === 'rgb(11, 18, 32)');
  // kalici ekran goruntusu kaniti degil; yalniz gorunur durum: koyu temada metin okunur renkte
  const textColor = await v.evaluate(() => getComputedStyle(document.querySelector('h1')).color);
  check('W12_koyu_temada_baslik_acik_renkli', textColor === 'rgb(232, 237, 246)', textColor);
  await v.locator('#theme-btn').click(); // Sistem'e don
  await v.emulateMedia({ colorScheme: 'light' });

  // ---- dil: TR -> EN ----
  await v.locator('#lang-btn').click();
  check('W12_dil_menusu_iki_bayrakli_secenek', (await v.locator('#lang-menu button svg.flag').count()) === 2);
  await v.locator('#lang-menu button[data-lang="en"]').click();
  await v.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 15000 });
  await v.waitForFunction(() => [...document.querySelectorAll('#nav button span')].some((s) => s.textContent === 'Vault'), null, { timeout: 15000 });
  const navEn = await v.locator('#nav button span').allTextContents();
  check('W12_ingilizce_gezinme_cevrildi', navEn.join('|') === 'Vault|Generator|Security and Settings|About', navEn);
  const headEn = await v.locator('.page-head h1').first().textContent();
  check('W12_ingilizce_sayfa_basligi_ve_aciklamasi', headEn === 'Vault' && /Search, view and edit your accounts/.test((await v.locator('.page-head .lead').first().textContent()) ?? ''), headEn);
  check('W12_ingilizce_dugme_ve_etiketler', /New Entry/.test((await v.locator('#btn-new').textContent()) ?? '') && /Lock/.test((await v.locator('#lock-btn').textContent()) ?? ''));
  const listEn = await v.locator('#entry-list').textContent();
  check('W12_kullanici_verisi_ceviriden_etkilenmez', /Sil/.test(listEn ?? '') && /Kaydet/.test(listEn ?? '') && !/Delete|Save/.test(listEn ?? ''), listEn);
  await v.locator('#entry-list button').first().click();
  await v.waitForSelector('#detail-title');
  const detailEn = await v.locator('#detail').textContent();
  check('W12_ayrinti_ingilizce_etiketler_kullanici_verisi_ayni', /Username/.test(detailEn ?? '') && /Last Updated/.test(detailEn ?? '') && (await v.locator('#detail-title').textContent()) === 'Sil', detailEn?.slice(0, 200));
  await v.locator('#nav button[data-tab="generator"]').click();
  await v.waitForSelector('.page-head h1');
  check('W12_uretici_ingilizce', (await v.locator('.page-head h1').textContent()) === 'Password Generator' && /Generate New Password/.test((await v.locator('#view').textContent()) ?? ''));
  await v.locator('#nav button[data-tab="settings"]').click();
  await v.getByRole('heading', { name: 'Backup and Transfer' }).waitFor({ timeout: 15000 });
  check('W12_ayarlar_ingilizce_yedek_bolumu', true);
  await v.locator('#nav button[data-tab="about"]').click();
  await v.getByRole('heading', { name: 'About' }).first().waitFor({ timeout: 10000 });
  // dil tercihi kalici
  const stored2 = await (await b.sw()).evaluate(async () => (await chrome.storage.local.get('uiPrefs'))['uiPrefs']);
  check('W12_dil_tercihi_kaydedildi', stored2?.lang === 'en', stored2);
  await v.reload();
  await v.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 15000 });
  check('W12_dil_tercihi_yeniden_acilista_korunur', true);
  check('W12_dil_degisince_kasa_acik_kalir', (await b.msg('UI_STATUS')).state === 'UNLOCKED');

  // ---- popup da ayni tercihi izler ----
  const tabPage = await b.ctx.newPage();
  await b.ctx.route('https://dil.example.org/**', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>X</title><form onsubmit="return false"><input name="username" autocomplete="username"><input type="password" name="password" autocomplete="current-password"></form>' }));
  await tabPage.goto('https://dil.example.org/');
  await tabPage.bringToFront();
  await sleep(500);
  const pop = await openPopup(b);
  await pop.ready();
  const popTxt = await pop.text();
  check('W12_popup_ingilizce_tercihi_izler', /Accounts/.test(popTxt) && /Open Vault/.test(popTxt), popTxt.slice(0, 200));
  await pop.done();
  await tabPage.close();

  // ---- duyarli yerlesim: her ekran, her genislik, hem EN hem TR ----
  const tabs = ['vault', 'generator', 'settings', 'about'];
  const bad = [];
  for (const lang of ['en', 'tr']) {
    if (lang === 'tr') {
      await v.locator('#lang-btn').click();
      await v.locator('#lang-menu button[data-lang="tr"]').click();
      await v.waitForFunction(() => document.documentElement.lang === 'tr', null, { timeout: 15000 });
      await v.locator('#lock-btn:not([hidden])').waitFor({ timeout: 15000 });
    }
    for (const t of tabs) {
      await v.locator(`#nav button[data-tab="${t}"]`).click();
      await sleep(900);
      for (const w of widths) {
        await v.setViewportSize({ width: w, height: 900 });
        await sleep(150);
        const o = await overflow(v);
        if (o) bad.push(`${lang}/${t}/${w}: ${JSON.stringify(o)}`);
      }
      await v.setViewportSize({ width: 1100, height: 900 });
    }
  }
  check('W12_hicbir_ekran_hicbir_genislikte_yatay_tasmaz', bad.length === 0, bad.slice(0, 5));
  await v.setViewportSize({ width: 1100, height: 900 });
  await v.locator('#nav button[data-tab="vault"]').click();
  await sleep(500);
  const geo = await v.evaluate(() => {
    const s = document.querySelector('.sidebar').getBoundingClientRect();
    const m = document.querySelector('main').getBoundingClientRect();
    return { sideLeftOfMain: s.right <= m.left + 1, sideW: Math.round(s.width) };
  });
  check('W12_genis_ekranda_sol_menu_icerigin_solunda', geo.sideLeftOfMain && geo.sideW > 150, geo);
  await v.setViewportSize({ width: 320, height: 900 });
  await sleep(200);
  const small = await v.evaluate(() => {
    const items = [...document.querySelectorAll('#nav li')].map((li) => li.getBoundingClientRect());
    return { n: items.length, rows: new Set(items.map((r) => Math.round(r.top))).size };
  });
  check('W12_dar_ekranda_menu_iki_satirda_iki_sutun', small.n === 4 && small.rows === 2, small);
  await v.setViewportSize({ width: 1100, height: 900 });

  // ---- liste yuklenirken acilan kayit formu, liste gelince silinmez ----
  const slow = await b.ctx.newPage();
  await slow.addInitScript(() => {
    const orig = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (m) => (m && m.type === 'UI_ENTRY_LIST' ? new Promise((r) => setTimeout(() => r(orig(m)), 2500)) : orig(m));
  });
  await slow.goto(`chrome-extension://${b.id}/vault.html`);
  await slow.locator('#btn-new').waitFor({ timeout: 15000 });
  await slow.locator('#btn-new').click();
  await slow.getByLabel('Başlık', { exact: true }).fill('Yarım Kalan Kayıt');
  await sleep(3500); // geciken liste cevabi geldi
  check('W12_liste_yuklenirken_acilan_form_yazilanlari_kaybetmez', (await slow.getByLabel('Başlık', { exact: true }).inputValue()) === 'Yarım Kalan Kayıt', await slow.getByLabel('Başlık', { exact: true }).inputValue());
  await slow.close();

  // ============ PROFIL 2: tarayici dili Ingilizce -> varsayilan Ingilizce ============
  const ext2 = await prepareExt(root, 'E');
  const b2 = await launch({ channel, root, name: 'E', ext: ext2, appRoute: false });
  live.push(b2);
  await b2.ctx.addInitScript(() => { Object.defineProperty(navigator, 'language', { get: () => 'en-US' }); });
  const v2 = await vaultPage(b2);
  await v2.getByRole('heading', { name: 'Welcome to İnnova Key' }).waitFor({ timeout: 15000 });
  check('W12_tarayici_dili_ingilizce_ise_varsayilan_ingilizce', (await v2.evaluate(() => document.documentElement.lang)) === 'en');
  await v2.close();
  const v3 = await b2.ctx.newPage();
  await b2.ctx.addInitScript(() => { Object.defineProperty(navigator, 'language', { get: () => 'de-DE' }); });
  await v3.goto(`chrome-extension://${b2.id}/vault.html`);
  await v3.getByRole('heading', { name: 'Welcome to İnnova Key' }).waitFor({ timeout: 15000 });
  check('W12_desteklenmeyen_tarayici_dili_ingilizceye_duser', true);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1400);
} finally {
  for (const x of live) await x.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
