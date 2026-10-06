// W03 gercek tarayici dogrulamasi. Calistirma: node tests/e2e/w03-spike.mjs [chrome|msedge]
// Sure beklemeli senaryolar icerir (~2-3 dk). Gercek siteye istek yok; HTTPS fixture playwright route ile yerel.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { stubOsIdle } from './idle-stub.mjs';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'Sentetik W03 Tarayici Ana Parola 2026';
const profile = mkdtempSync(join(tmpdir(), 'innova-w03-'));
const ext = join(profile, 'ext');
cpSync(resolve(process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'), ext, { recursive: true });
await stubOsIdle(ext); // bkz. idle-stub.mjs (gercek OS idle bu testte denenmez)
await build({ entryPoints: { probe3: 'tests/e2e/w03-probe.ts' }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120', platform: 'browser', logLevel: 'silent' });
writeFileSync(join(ext, 'probe3.html'), '<!doctype html><meta charset="utf-8"><title>probe3</title><script type="module" src="probe3.js"></script>');

const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ctx, cdp, id;

async function launch() {
  ctx = await chromium.launchPersistentContext(profile, {
    channel, headless: false,
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  cdp = await ctx.browser().newBrowserCDPSession();
  ({ id } = await cdp.send('Extensions.loadUnpacked', { path: ext }));
  // Kurulum olaylari (onInstalled -> STARTUP kilidi) tamamlansin; gercek kullanimda bu kurulum aninda olur
  if (!ctx.serviceWorkers().some((w) => w.url().includes(id))) await ctx.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => undefined);
  await sleep(1500);
  await ctx.route('https://fixture.innova.com.tr/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>f</title><p>fixture</p>' }));
}
async function sw() {
  const find = () => ctx.serviceWorkers().find((w) => w.url().includes(id));
  return find() ?? (await ctx.waitForEvent('serviceworker', { timeout: 15000 }));
}
async function uiPage() {
  const p = await ctx.newPage();
  let last;
  for (let i = 0; i < 10; i++) { // yeniden yukleme sonrasi eklenti hazir olana kadar kisa yeniden deneme
    try {
      await p.goto(`chrome-extension://${id}/probe3.html`);
      await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 5000 });
      return p;
    } catch (e) {
      last = e;
      await sleep(1000);
    }
  }
  throw last;
}
let ui; // canli UI sayfasi
async function U() {
  if (ui && !ui.isClosed()) return ui;
  if (ui) R.info.uiPageClosedByBrowser = (R.info.uiPageClosedByBrowser ?? 0) + 1;
  ui = await uiPage();
  return ui;
}
const call = (p, fn, ...args) => p.evaluate(([f, a]) => globalThis.__w03[f](...a), [fn, args]);
const setPrefs = async (idleSeconds, absoluteSeconds) => (await sw()).evaluate(([i, a]) => chrome.storage.local.set({ 'innova.prefs.v1': { idleSeconds: i, absoluteSeconds: a } }), [idleSeconds, absoluteSeconds]);
const status = async (p) => (await call(p, 'send', 'UI_STATUS'))['state'];
const probe = async (p, payload) => call(p, 'send', 'UI_GUARD_PROBE', payload);
const swHasSession = async () => (await sw()).evaluate(async () => !!(await chrome.storage.session.get('innova.session.v1'))['innova.session.v1']);

try {
  await launch();
  R.info.browserVersion = ctx.browser().version();
  await setPrefs(300, 30);
  ui = await uiPage();
  R.info.vaultCreated = await call(await U(), 'createVault', MASTER);

  // --- Temel unlock (gercek paketli worker, gercek WASM) ---
  check('baslangicta_kilitli', (await status(await U())) === 'LOCKED');
  const wrong = await call(await U(), 'unlock', 'yanlis ana parola numarasi 1');
  check('yanlis_parola_AUTH_FAILED', wrong.ok === false && wrong.code === 'AUTH_FAILED', wrong);
  check('yanlis_parola_sonrasi_hala_kilitli', (await status(await U())) === 'LOCKED');
  check('yanlis_parola_session_yok', (await swHasSession()) === false);
  const t0 = Date.now();
  const ok = await call(await U(), 'unlock', MASTER);
  R.info.unlockMs = Date.now() - t0;
  check('dogru_parola_acar', ok.ok === true, ok);
  check('unlock_sonrasi_UNLOCKED', (await status(await U())) === 'UNLOCKED');
  check('guard_fresh_unlock_hemen_sonra_ok', (await probe(await U(), { fresh: true })).ok === true);

  // --- A041/A053: icerik betigi baglami ---
  const web = await ctx.newPage();
  await web.goto('https://fixture.innova.com.tr/');
  const before = await (await sw()).evaluate(async () => (await chrome.storage.session.get('innova.session.v1'))['innova.session.v1']);
  const cs = await (await sw()).evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://fixture.innova.com.tr/*' });
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        const id = () => crypto.randomUUID();
        const m = (type, payload) => chrome.runtime.sendMessage({ protocolVersion: 1, requestId: id(), type, ...(payload ? { payload } : {}) });
        const o = { storage: {} };
        for (const area of ['session', 'local', 'managed']) {
          try { o.storage[area] = 'ERISILDI:' + JSON.stringify(await chrome.storage[area].get(null)).slice(0, 80); } catch (e) { o.storage[area] = 'ENGEL:' + String(e.message).slice(0, 60); }
        }
        for (const t of ['UI_STATUS', 'UI_LOCK', 'UI_TOUCH', 'UI_GUARD_PROBE', 'UI_UNLOCK_BEGIN', 'UI_UNLOCK_COMPLETE']) o[t] = (await m(t, t === 'UI_TOUCH' ? { epochId: 'x' } : undefined))?.code;
        o.hello = (await m('CS_HELLO')).ok;
        return o;
      },
    });
    return r.result;
  });
  R.info.contentScript = cs;
  check('A041_cs_session_engelli', String(cs.storage.session).startsWith('ENGEL'), cs.storage);
  check('A041_cs_local_engelli', String(cs.storage.local).startsWith('ENGEL'), cs.storage);
  check('A041_cs_managed_engelli', String(cs.storage.managed).startsWith('ENGEL'), cs.storage);
  check('A053_cs_UI_mesajlari_reddedilir', ['UI_STATUS', 'UI_LOCK', 'UI_TOUCH', 'UI_GUARD_PROBE', 'UI_UNLOCK_BEGIN', 'UI_UNLOCK_COMPLETE'].every((t) => cs[t] === 'SENDER_NOT_ALLOWED'), cs);
  const after = await (await sw()).evaluate(async () => (await chrome.storage.session.get('innova.session.v1'))['innova.session.v1']);
  check('A053_cs_sonrasi_oturum_degismedi', after && before && after.deadline === before.deadline && after.lastActivity === before.lastActivity && after.epochId === before.epochId, { before, after });
  check('local_storage_DEK_icermez', await (await sw()).evaluate(async (dek) => !JSON.stringify(await chrome.storage.local.get(null)).includes(dek), after.dek));
  await web.close();

  // --- A050/A051/A026: KDF yarisi, iptal, cakisan unlock ---
  await call(await U(), 'send', 'UI_LOCK');
  check('A052_UI_CORE_LOCKED_bildirimi', (await call(await U(), 'locks')).includes('MANUAL'), await call(await U(), 'locks'));
  const late = await call(await U(), 'lateKdf', MASTER);
  check('A050_gec_KDF_cevabi_acamaz', late.done.ok === false && late.done.code === 'STALE_ATTEMPT' && late.state === 'LOCKED', late);
  const cancel = await call(await U(), 'cancelKdf', MASTER);
  check('A026_iptal_worker_sonlandirir', cancel.result === 'KdfCancelled' && cancel.terminatedDelta >= 1 && cancel.active === false, cancel);
  const ov = await call(await U(), 'overlap', MASTER);
  check('A051_cakisan_unlock_ilk_gecersiz_ikinci_gecerli', ov.first === 'STALE_ATTEMPT' && ov.second === 'OK', ov);
  check('A051_sonuc_UNLOCKED', (await status(await U())) === 'UNLOCKED');

  // --- A043: worker kapat -> yeniden uyan worker gecerli deadline icinde calisir ---
  await call(await U(), 'send', 'UI_LOCK');
  check('kilit_sonrasi_session_silindi', (await swHasSession()) === false);
  const u2 = await call(await U(), 'unlock', MASTER);
  check('A043_hazirlik_unlock', u2.ok === true, u2);
  const targets = (await cdp.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'service_worker' && t.url.includes(id));
  for (const t of targets) await cdp.send('Target.closeTarget', { targetId: t.targetId });
  const unlockedAt = Date.now();
  check('A043_worker_yeniden_basladi_ve_acik', (await status(await U())) === 'UNLOCKED' && (Date.now() - unlockedAt) < 25000);

  // --- A047: alarm calismasa da sure dolunca ilk sir istegi reddedilir ---
  await (await sw()).evaluate(() => chrome.alarms.clearAll());
  R.info.alarmCleared = true;
  await sleep(Math.max(0, 33000 - (Date.now() - unlockedAt)));
  const swAlive = (await cdp.send('Target.getTargets')).targetInfos.some((t) => t.type === 'service_worker' && t.url.includes(id));
  R.info.swAliveAfterIdle = swAlive;
  const pr = await probe(await U(), { fresh: false });
  check('A047_alarm_yok_sure_dolunca_reddedilir', pr.ok === false && pr.code === 'LOCKED', pr);
  check('A047_session_temizlendi', (await swHasSession()) === false);

  // --- A054: kullanici etkin olsa da mutlak sure ---
  const u3 = await call(await U(), 'unlock', MASTER);
  check('A054_hazirlik_unlock', u3.ok === true, u3);
  const epoch = u3.epochId;
  const startB = Date.now();
  let touchesOk = 0;
  const touchLog = [];
  while (Date.now() - startB < 26000) {
    await sleep(6000);
    const t = await call(await U(), 'send', 'UI_TOUCH', { epochId: epoch });
    touchLog.push({ at: Date.now() - startB, ok: t.ok, code: t.code });
    if (t.ok === true) touchesOk++;
  }
  R.info.touchesOkBeforeDeadline = touchesOk;
  R.info.touchLog = touchLog;
  R.info.unlockU3 = { ok: u3.ok, at: startB - Date.now() };
  await sleep(Math.max(0, 31500 - (Date.now() - startB)));
  const afterAbs = await call(await U(), 'send', 'UI_TOUCH', { epochId: epoch });
  check('A054_etkin_olsa_da_mutlak_sure_kilitler', touchesOk >= 3 && afterAbs.ok === false, { touchesOk, afterAbs });

  // --- A045: bosta suresi (idle=15 sn). Yeniden etkinlik tek basina anahtari geri getirmez ---
  await setPrefs(15, 300);
  const u4 = await call(await U(), 'unlock', MASTER);
  check('A045_hazirlik_unlock', u4.ok === true, u4);
  await sleep(17500);
  const idleProbe = await probe(await U(), {});
  check('A045_idle_sonrasi_kilitli', idleProbe.ok === false, idleProbe);
  const touchAfter = await call(await U(), 'send', 'UI_TOUCH', { epochId: u4.epochId });
  check('A045_etkinlik_anahtari_geri_getirmez', touchAfter.ok === false && (await status(await U())) === 'LOCKED', touchAfter);

  // --- A044: reload ---
  await setPrefs(300, 300);
  const u5 = await call(await U(), 'unlock', MASTER);
  check('A044_hazirlik_unlock', u5.ok === true, u5);
  const oldEpoch = u5.epochId;
  // runtime.reload() CDP ile yuklenen gecici eklentiyi geri getirmiyor; kaldir + ayni yoldan yeniden yukle (devre disi/guncelleme benzeri)
  const uninstall = await cdp.send('Extensions.uninstall', { id }).then(() => 'OK', (e) => String(e.message).slice(0, 120));
  R.info.uninstall = uninstall;
  await sleep(2500);
  let reloadedId = id;
  // Reload'da tarayici eski uzanti sayfalarini kapatir ya da baglantisini gecersiz kilar (ikisi de eski UI yetkisini bitirir)
  let staleMsg;
  try {
    staleMsg = ui.isClosed() ? 'UI_SAYFASI_KAPATILDI' : await ui.evaluate(async () => { try { const r = await chrome.runtime.sendMessage({ protocolVersion: 1, requestId: crypto.randomUUID(), type: 'UI_STATUS' }); return JSON.stringify(r); } catch (e) { return 'HATA:' + String(e.message).slice(0, 60); } });
  } catch (e) {
    staleMsg = 'UI_SAYFASI_KAPATILDI';
  }
  R.info.staleUiAfterReload = staleMsg;
  check('A044_eski_UI_reload_sonrasi_calismaz', staleMsg === 'UI_SAYFASI_KAPATILDI' || String(staleMsg).startsWith('HATA:'), staleMsg);
  // eklenti yeniden yuklenmis olmali: yeni sayfa ac, durum kilitli
  let ui2;
  try {
    const exts = (await cdp.send('Target.getTargets')).targetInfos.filter((t) => t.url.startsWith(`chrome-extension://${reloadedId}/`));
    R.info.extTargetsAfterReload = exts.map((t) => t.type);
    check('A044_reload_eklentiyi_kaldirdi_eski_hedef_yok', exts.length === 0, exts);
    // CDP ile yuklenen gecici eklenti reload'da kaldirilir; ayni yoldan yeniden yukle (guncelleme/yeniden etkinlestirme benzeri)
    const re = await cdp.send('Extensions.loadUnpacked', { path: ext });
    check('A044_ayni_kimlikle_yeniden_yuklendi', re.id === reloadedId, re);
    ui2 = await uiPage();
    check('A044_reload_sonrasi_kilitli', (await status(ui2)) === 'LOCKED');
    check('A044_reload_sonrasi_session_yok', (await swHasSession()) === false);
    const staleEpoch = await call(ui2, 'send', 'UI_TOUCH', { epochId: oldEpoch });
    check('A044_eski_epoch_yetkisiz', staleEpoch.ok === false, staleEpoch);
  } catch (e) {
    check('A044_reload_dogrulamasi', false, String(e.message).slice(0, 200));
  }

  // --- A042: tarayici tamamen kapat/ac ---
  ui2 ??= await uiPage();
  R.info.vaultStateAfterReinstall = await call(ui2, 'vaultState');
  check('A044_kaldirma_yerel_veriyi_siler', R.info.vaultStateAfterReinstall === 'EMPTY', R.info.vaultStateAfterReinstall);
  R.info.vaultRecreated = await call(ui2, 'createVault', MASTER);
  await setPrefs(300, 300);
  const u6 = await call(ui2, 'unlock', MASTER);
  check('A042_hazirlik_unlock', u6.ok === true, u6);
  check('A042_kapatmadan_once_session_var', (await swHasSession()) === true);
  await ctx.close();
  await sleep(1500);
  await launch();
  check('A042_restart_sonrasi_session_yok', (await swHasSession()) === false);
  const ui3 = await uiPage();
  check('A042_restart_sonrasi_kilitli', (await status(ui3)) === 'LOCKED');
  check('A042_kasa_kalici_durumda', (await call(ui3, 'vaultState')) === 'OK');
  const again = await call(ui3, 'unlock', MASTER);
  check('A042_yeniden_ana_parola_gerekir_ve_acar', again.ok === true, again);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 800);
} finally {
  await ctx?.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
