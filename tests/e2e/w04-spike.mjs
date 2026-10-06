// W04 gercek tarayici dogrulamasi. Calistirma: node tests/e2e/w04-spike.mjs [chrome|msedge]
// Gercek siteye istek yok: HTTPS sayfalari playwright route ile yerel olarak sunulur.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { stubOsIdle } from './idle-stub.mjs';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'Sentetik W04 Tarayici Ana Parola 2026';
const profile = mkdtempSync(join(tmpdir(), 'innova-w04-'));
const ext = join(profile, 'ext');
cpSync(resolve(process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'), ext, { recursive: true });
await stubOsIdle(ext); // bkz. idle-stub.mjs (gercek OS idle bu testte denenmez)
await build({ entryPoints: { probe4: 'tests/e2e/w04-probe.ts' }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120', platform: 'browser', logLevel: 'silent' });
writeFileSync(join(ext, 'probe4.html'), '<!doctype html><meta charset="utf-8"><title>probe4</title><script type="module" src="probe4.js"></script>');

const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
let ctx, cdp, id, ui;

try {
  ctx = await chromium.launchPersistentContext(profile, {
    channel, headless: false,
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  cdp = await ctx.browser().newBrowserCDPSession();
  ({ id } = await cdp.send('Extensions.loadUnpacked', { path: ext }));
  R.info.browserVersion = ctx.browser().version();
  // Kurulum olaylari (onInstalled -> STARTUP kilidi) tamamlansin; gercek kullanimda bu kurulum aninda olur
  if (!ctx.serviceWorkers().some((w) => w.url().includes(id))) await ctx.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => undefined);
  await new Promise((r) => setTimeout(r, 1500));
  const pages = {
    'https://jenkins.innova.com.tr/': 'jenkins', 'https://jira.innova.com.tr/': 'jira', 'https://dis-ornek.example.com/': 'dis',
    'http://jenkins.innova.com.tr/': 'http', 'https://jenkins.innova.com.tr:8443/': 'port',
  };
  for (const u of Object.keys(pages)) await ctx.route(`${u}**`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>SAHTE-BASLIK innova.com.tr</title><p>fixture</p>' }));
  const sw = async () => ctx.serviceWorkers().find((w) => w.url().includes(id)) ?? (await ctx.waitForEvent('serviceworker', { timeout: 15000 }));
  const call = (fn, ...a) => ui.evaluate(([f, args]) => globalThis.__w04[f](...args), [fn, a]);
  const msg = (type, payload) => call('send', type, payload);

  ui = await ctx.newPage();
  await ui.goto(`chrome-extension://${id}/probe4.html`);
  await ui.waitForFunction(() => document.body.dataset.ready === '1');

  // --- Izinler (A071/A072 gercek): yalniz kurumsal host; genis grant yok ---
  const perms = await (await sw()).evaluate(async () => ({
    granted: (await chrome.permissions.getAll()).origins,
    broad: await chrome.permissions.contains({ origins: ['https://*/*'] }),
    ext: await chrome.permissions.contains({ origins: ['https://dis-ornek.example.com/*'] }),
    jenkins: await chrome.permissions.contains({ origins: ['https://jenkins.innova.com.tr/*'] }),
  }));
  R.info.perms = perms;
  check('A072_yalniz_kurumsal_host_grant', perms.granted.length === 1 && perms.granted[0] === 'https://*.innova.com.tr/*', perms.granted);
  check('A072_genis_kume_grant_yok', perms.broad === false);
  check('A071_dis_site_izni_yok', perms.ext === false);
  check('kurumsal_host_izni_var', perms.jenkins === true);

  // --- Managed storage: politika yok => {} ; okuma hatasi degil (A137 ayrimi) ---
  const managed = await (await sw()).evaluate(async () => { try { return { ok: true, v: await chrome.storage.managed.get(null) }; } catch (e) { return { ok: false, e: String(e.message).slice(0, 80) }; } });
  R.info.managed = managed;
  check('managed_politika_yok_bos_nesne', managed.ok === true && Object.keys(managed.v).length === 0, managed);

  // --- Dinamik content script kaydi (A073 gercek: kurumsal desen, tek kayit) ---
  const regs = await (await sw()).evaluate(async () => (await chrome.scripting.getRegisteredContentScripts()).map((r) => ({ id: r.id, matches: r.matches, js: r.js, world: r.world, allFrames: r.allFrames })));
  R.info.regs = regs;
  check('A073_kurumsal_kayit_var_tek', regs.length === 1 && regs[0].matches[0] === 'https://*.innova.com.tr/*' && regs[0].js[0] === 'content.js' && regs[0].world === 'ISOLATED' && regs[0].allFrames === true, regs);

  // --- Sayfalar ---
  const tabs = {};
  for (const [u, k] of Object.entries(pages)) {
    const p = await ctx.newPage();
    await p.goto(u).catch(() => undefined);
    tabs[k] = p;
  }
  const tabId = async (urlPrefix) => (await sw()).evaluate(async (pre) => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith(pre))?.id ?? null, urlPrefix);
  const ids = { jenkins: await tabId('https://jenkins.innova.com.tr/'), jira: await tabId('https://jira.innova.com.tr/'), dis: null };
  // Izni olmayan sitenin URL'si uzantiya gorunmez (activeTab/host izni yok): sekme kimligi olusturma sirasindan bulunur
  ids.dis = ids.jira + 1;
  R.info.tabIds = ids;

  // --- Site bilgisi (kilitliyken de): gercek hedef, kurumsal, izin ---
  const infoJ = await msg('UI_SITE_INFO', { tabId: ids.jenkins });
  check('A057_kurumsal_tanindi', infoJ.ok && infoJ.supported && infoJ.corporate === true && infoJ.origin === 'https://jenkins.innova.com.tr' && infoJ.browserPermission === true, infoJ);
  check('UI_SITE_INFO_baslik_kullanmaz', !JSON.stringify(infoJ).includes('SAHTE-BASLIK'));
  const infoD = await msg('UI_SITE_INFO', { tabId: ids.dis });
  check('A071_izinsiz_dis_sitenin_URLsi_uzantiya_gorunmez', infoD.ok === false && infoD.code === 'NO_TAB_ACCESS', infoD);
  const lockedStatus = await msg('UI_SITE_STATUS', { tabId: ids.jenkins });
  check('kilitliyken_hesap_listesi_yok', lockedStatus.ok === false && lockedStatus.code === 'LOCKED', lockedStatus);
  const noTab = await msg('UI_SITE_INFO', { tabId: 99999999 });
  check('gecersiz_sekme_NO_TAB_ACCESS', noTab.ok === false && noTab.code === 'NO_TAB_ACCESS', noTab);
  const badTab = await msg('UI_SITE_INFO', { tabId: 'x' });
  check('tabId_tipi_dogrulanir', badTab.ok === false, badTab);

  // --- Vault + unlock + eslesme ---
  const seeded = await call('seed', MASTER);
  const u = await call('unlock', MASTER);
  check('unlock_ok', u.ok === true, u);
  const stJ = await msg('UI_SITE_STATUS', { tabId: ids.jenkins });
  check('A057_69_kesif_otomatik_doldurmaz_NEEDS_TRUST', stJ.ok && stJ.result.kind === 'MATCH' && stJ.result.auto.decision === 'NEEDS_TRUST' && stJ.result.tier === 'CORPORATE_INNOVA', stJ);
  const raw = JSON.stringify(stJ);
  check('UI_SITE_STATUS_parola_icermez', !raw.includes('W04-PAROLA') && !raw.includes('"password"'), raw.slice(0, 200));
  const trustJ = await msg('UI_TRUST_ORIGIN', { tabId: ids.jenkins, entryId: seeded.corp });
  check('A069_guven_verildi', trustJ.ok === true, trustJ);
  const stJ2 = await msg('UI_SITE_STATUS', { tabId: ids.jenkins });
  check('A069_tekrar_ziyarette_FILL', stJ2.ok && stJ2.result.auto.decision === 'FILL' && stJ2.result.auto.via === 'USER_TRUST', stJ2);
  const stJira = await msg('UI_SITE_STATUS', { tabId: ids.jira });
  check('A069_diger_subdomain_hala_guvensiz', stJira.ok && stJira.result.auto.decision === 'NEEDS_TRUST', stJira);

  // --- Dis site: izin yok -> guven verilemez (A071) ---
  const trustD = await msg('UI_TRUST_ORIGIN', { tabId: ids.dis, entryId: seeded.ext });
  check('A071_izinsiz_dis_site_guven_yok', trustD.ok === false && ['NO_TAB_ACCESS', 'NO_PERMISSION'].includes(trustD.code), trustD);
  const stD = await msg('UI_SITE_STATUS', { tabId: ids.dis });
  check('A071_izinsiz_dis_site_gozlem_yok', stD.ok === false && stD.code === 'NO_TAB_ACCESS', stD);

  // --- Desteklenmeyen: http / farkli port ---
  const infoH = await msg('UI_SITE_INFO', { tabId: await tabId('http://jenkins.innova.com.tr/') });
  check('A060_http_desteklenmez_ya_da_erisim_yok', (infoH.ok === true && infoH.supported === false && infoH.reason === 'NOT_HTTPS') || (infoH.ok === false && infoH.code === 'NO_TAB_ACCESS'), infoH);
  const infoP = await msg('UI_SITE_INFO', { tabId: await tabId('https://jenkins.innova.com.tr:8443/') });
  check('A061_port_8443_kurumsal_degil', (infoP.ok === true && infoP.corporate === false && infoP.origin === 'https://jenkins.innova.com.tr:8443') || (infoP.ok === false && infoP.code === 'NO_TAB_ACCESS'), infoP);

  // --- Icerik betigi: izinli kurumsal sayfada mesaj kabul; baska mesaj turu reddedilir ---
  const cs = await (await sw()).evaluate(async (tid) => {
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tid },
      func: async () => {
        const m = (type) => chrome.runtime.sendMessage({ protocolVersion: 1, requestId: crypto.randomUUID(), type });
        return { hello: (await m('CS_HELLO')).ok, site: (await m('UI_SITE_STATUS')).code, trust: (await m('UI_TRUST_ORIGIN')).code, reset: (await m('UI_RESET_TRUST')).code, info: (await m('UI_SITE_INFO')).code };
      },
    });
    return r.result;
  }, ids.jenkins);
  check('A073_izinli_CS_HELLO_kabul', cs.hello === true, cs);
  check('CS_yeni_UI_mesajlari_reddedilir', cs.site === 'SENDER_NOT_ALLOWED' && cs.trust === 'SENDER_NOT_ALLOWED' && cs.reset === 'SENDER_NOT_ALLOWED' && cs.info === 'SENDER_NOT_ALLOWED', cs);

  // --- Kalici depoda plaintext origin/id yok ---
  const leaks = await call('leak', ['jenkins', 'innova.com.tr', 'dis-ornek', seeded.corp, 'W04-PAROLA']);
  check('A039_cihaz_durumunda_plaintext_origin_yok', leaks.every((x) => x === false), leaks);

  // --- Acik sifirlama (taze dogrulama) ve kilit ---
  const reset = await msg('UI_RESET_TRUST');
  check('guvenleri_sifirla_taze_auth_ile', reset.ok === true, reset);
  const stJ3 = await msg('UI_SITE_STATUS', { tabId: ids.jenkins });
  check('sifirlama_sonrasi_NEEDS_TRUST', stJ3.ok && stJ3.result.auto.decision === 'NEEDS_TRUST', stJ3);
  await msg('UI_LOCK');
  const afterLock = await msg('UI_SITE_STATUS', { tabId: ids.jenkins });
  check('kilit_sonrasi_site_durumu_LOCKED', afterLock.ok === false && afterLock.code === 'LOCKED', afterLock);
  check('kilit_sonrasi_site_bilgisi_hala_sirsiz_calisir', (await msg('UI_SITE_INFO', { tabId: ids.jenkins })).ok === true);

  // --- Popup smoke: desteklenmeyen (uzanti sayfasi) sekmede hata vermeden render ---
  const popup = await ctx.newPage();
  const errors = [];
  popup.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.waitForTimeout(800);
  R.info.popupText = (await popup.locator('#izin').innerText()).slice(0, 120);
  check('popup_render_hatasiz', errors.length === 0, errors);
  check('popup_desteklenmeyen_sayfada_https_degil_mesaji', /HTTPS değil|erişim yok/.test(R.info.popupText), R.info.popupText);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 800);
} finally {
  await ctx?.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
