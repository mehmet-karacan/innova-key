// A071 (ELLE ADIM GEREKTIRIR): gercek izin reddi. Eklenti paketten acilir; elle adimlar: popup'ta "Bu Siteye Izin Ver" -> Chrome izin penceresinde "Reddet".
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { launch, openPopup, prepareExt, sleep, vaultPage, waitVault } from '../lib/browser.mjs';

const OUT = process.argv[2];
const SITE = 'https://dis.example.org';
const M = 'A071-Ana-Parola-Sentetik-2026!!';
const zipDir = mkdtempSync(join(tmpdir(), 'innova-a071zip-'));
spawnSync(join(process.env['SystemRoot'] ?? 'C:/Windows', 'System32', 'tar.exe'), ['-xf', resolve('dist/innova-anahtar-0.0.1.zip'), '-C', zipDir]);
process.env['INNOVA_EXT_DIR'] = zipDir;
const root = mkdtempSync(join(tmpdir(), 'innova-a071-'));
const ext = await prepareExt(root, 'A');
const b = await launch({ channel: 'chrome', root, name: 'A', ext, appRoute: false });
mkdirSync(OUT, { recursive: true });
const R = { checks: {}, info: { browser: b.version } };
const check = (n, ok, d) => { R.checks[n] = ok === true; if (ok !== true) R.info[`${n}_detail`] = d; };
const page = '<!doctype html><meta charset="utf-8"><title>Dis Site</title><body style="font-family:sans-serif;padding:2rem"><h2>Dis site (test)</h2><form onsubmit="return false"><p><input name="username" autocomplete="username"></p><p><input type="password" name="password" autocomplete="current-password"></p><button id="go" type="submit">Giris</button></form>';
await b.ctx.route(/^https:\/\/dis\.example\.org\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: page }));
const v = await vaultPage(b);
await v.getByRole('heading', { name: 'İnnova Anahtar’a Hoş Geldiniz' }).waitFor({ timeout: 15000 });
const f = v.locator('#view form input');
await f.nth(0).fill(M);
await f.nth(1).fill(M);
await v.locator('#ack').check();
await v.getByRole('button', { name: 'Kasayı Oluştur' }).click();
await waitVault(v);
await v.locator('#btn-new').click();
await v.getByLabel('Başlık', { exact: true }).fill('Dış Site Test Hesabı');
await v.getByLabel('Kullanıcı Adı', { exact: true }).fill('a071-kullanici');
await v.getByLabel('Parola', { exact: true }).fill('A071-SENTETIK-PAROLA-1');
await v.getByLabel('Site 1 adresi').fill(SITE);
await v.getByRole('button', { name: 'Kaydet', exact: true }).click();
await v.waitForFunction(() => [...document.querySelectorAll('#entry-list li button')].some((x) => x.textContent.includes('Dış Site')), null, { timeout: 10000 });
const sw = await b.sw();
const permNow = () => sw.evaluate(async (o) => chrome.permissions.contains({ origins: [`${o}/*`] }), SITE);
check('hazirlik_kasa_acik_kayit_var', (await b.msg('UI_ENTRY_LIST')).entries?.length === 1);
check('hazirlik_baslangicta_izin_yok', (await permNow()) === false);
const t = await b.ctx.newPage();
await t.goto(`${SITE}/login`);
await t.bringToFront();
writeFileSync(join(OUT, 'HAZIR.txt'), 'ok');
console.log('HAZIR');

const waitFile = async (name, secs) => { for (let i = 0; i < secs && !existsSync(join(OUT, name)); i++) await sleep(1000); return existsSync(join(OUT, name)); };
for (let loop = 0; loop < 200; loop++) {
  if (existsSync(join(OUT, 'KAPAT.txt'))) break;
  if (existsSync(join(OUT, 'POPUP.txt'))) {
    rmSync(join(OUT, 'POPUP.txt'));
    await t.bringToFront();
    try { const p = await openPopup(b); await p.ready(); writeFileSync(join(OUT, 'popup-metin.txt'), await p.text()); } catch (e) { writeFileSync(join(OUT, 'popup-metin.txt'), 'POPUP HATA ' + String(e)); }
  }
  if (existsSync(join(OUT, 'KONTROL.txt'))) {
    rmSync(join(OUT, 'KONTROL.txt'));
    await t.bringToFront();
    check('A071_izin_reddedildi_tarayici_izni_yok', (await permNow()) === false);
    const scripts = await sw.evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).flatMap((s) => s.matches ?? []));
    check('A071_dis_site_icin_icerik_betigi_kayitli_degil', !scripts.some((m) => m.includes('dis.example.org')), scripts);
    check('A071_kasa_verisi_kaybolmadi', (await b.msg('UI_STATUS')).state === 'UNLOCKED' && (await b.msg('UI_ENTRY_LIST')).entries?.length === 1);
    await t.goto(`${SITE}/login`);
    await sleep(3000);
    const vals = await t.evaluate(() => ({ u: document.querySelector('input[name=username]').value, p: document.querySelector('input[type=password]').value }));
    check('A071_otomatik_doldurma_baslamadi', vals.u === '' && vals.p === '', vals);
    await t.fill('input[name=username]', 'yeni-kullanici');
    await t.fill('input[type=password]', 'A071-GIZLI-ADAY-PAROLA');
    await t.click('#go');
    await sleep(2500);
    const tid = await sw.evaluate(async (u) => (await chrome.tabs.query({})).find((x) => (x.url ?? '').startsWith(u))?.id ?? null, SITE);
    const cl = tid === null ? null : await b.msg('UI_CANDIDATE_LIST', { tabId: tid });
    check('A071_izinsiz_sitede_form_gozlenmedi_aday_yok', !!cl && cl.ok === true && cl.candidates.length === 0, cl);
    const info = tid === null ? null : await b.msg('UI_SITE_INFO', { tabId: tid });
    check('A071_arayuz_izin_yok_durumunu_gosterir', info?.browserPermission === false, info && { bp: info.browserPermission });
    // Tekrar tekrar istemez: popup yalniz kullanici tiklamasinda ister (statik test) ve sayfa yenilemesi istek acmaz
    await t.reload();
    await sleep(1500);
    check('A071_sayfa_yenilenince_izin_kendiliginden_istenmedi', (await permNow()) === false);
    R.allPassed = Object.values(R.checks).every(Boolean);
    writeFileSync(join(OUT, 'SONUC.json'), JSON.stringify(R, null, 2));
  }
  await sleep(1000);
}
await b.ctx.close();
