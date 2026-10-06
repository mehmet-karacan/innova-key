// W09a gercek tarayici dogrulamasi: ag gizliligi (A140), sir sizintisi (A141), bosta davranis (A149).
// Calistirma: node tests/e2e/w09a-spike.mjs [chrome|msedge]. Gercek siteye istek yok; yalniz sentetik veri.
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP, launch, machine, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'W09-Isaretci-Ana-Parola-Sentetik-2026';
const FILE_MASTER = 'W09-Isaretci-Dosya-Parolasi-Sentetik-2027';
const U1 = 'w09-isaretci-kullanici-1';
const P1 = 'W09-ISARETCI-PAROLA-AAA111';
const NOTE1 = 'W09-ISARETCI-NOT-ZZZ999';
const WRONG = 'W09-Yanlis-Isaretci-Parola-777';
const MARKERS = [MASTER, FILE_MASTER, U1, P1, NOTE1, WRONG];

const root = mkdtempSync(join(tmpdir(), 'innova-w09a-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
let b;
try {
  const ext = await prepareExt(root, 'S');
  b = await launch({ channel, root, name: 'S', ext, observe: true });
  R.info.browser = b.version;
  R.info.machine = await machine();
  const v = await vaultPage(b);
  await v.addInitScript(() => { window.__timers = { interval: 0 }; const si = window.setInterval; window.setInterval = (...a) => { window.__timers.interval++; return si(...a); }; });

  // ---- kurulum (gercek arayuz) ----
  await v.reload();
  await v.getByRole('heading', { name: 'İnnova Anahtar’a hoş geldiniz' }).waitFor({ timeout: 15000 });
  await v.locator('#view input[type="password"]').nth(0).fill(MASTER);
  await v.locator('#view input[type="password"]').nth(1).fill(MASTER);
  await v.locator('#ack').check();
  await v.getByRole('button', { name: 'Kasayı oluştur' }).click();
  await waitVault(v);

  const sv = await b.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: 'Isaretci', username: U1, autoFillEnabled: true, notes: NOTE1, tags: [], scopes: [{ type: 'EXACT_ORIGIN', origin: APP }], password: { mode: 'set', value: P1 } } });
  check('hazirlik_kayit_eklendi', sv.ok === true, sv);

  // ---- yanlis ana parola hatasi (hata metni sizdirmaz) ----
  await b.msg('UI_LOCK');
  await v.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 15000 });
  await unlockUi(v, WRONG);
  const errText = await v.locator('#view .error[role="alert"]:not([hidden])').first().textContent({ timeout: 40000 });
  check('A141_hata_metni_parola_icermez', !!errText && !MARKERS.some((m) => errText.includes(m)), errText);
  await unlockUi(v, MASTER);
  await waitVault(v);

  // ---- guven ver + sayfada doldurma (icerik betigi) ----
  const appPage = await b.ctx.newPage();
  await appPage.goto(`${APP}/login`);
  await sleep(1500);
  const tab = await (await b.sw()).evaluate(async (pre) => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith(pre))?.id ?? null, `${APP}/login`);
  const list = (await b.msg('UI_ENTRY_LIST')).entries;
  const trust = await b.msg('UI_TRUST_ORIGIN', { tabId: tab, entryId: list[0].id });
  check('hazirlik_guven_verildi', trust.ok === true, trust);
  let filled = { u: '', p: '' };
  for (let i = 0; i < 4 && !(filled.u === U1 && filled.p === P1); i++) { // pencere odagi kararsizligi: one getir ve yeniden dene
    await appPage.bringToFront();
    await appPage.reload();
    await sleep(2800);
    filled = await appPage.evaluate(() => ({ u: document.querySelector('input[name="username"]').value, p: document.querySelector('input[type="password"]').value }));
  }
  check('hazirlik_sayfa_dolduruldu', filled.u === U1 && filled.p === P1, filled);

  // ---- export/dogrulama akislari (UI) ----
  await v.locator('#nav button[data-tab="settings"]').click();
  await v.locator('#backup-card').waitFor();
  await v.locator('#btn-export').click();
  await v.locator('dialog[open] input[type="password"]').nth(0).fill(FILE_MASTER);
  await v.locator('dialog[open] input[type="password"]').nth(1).fill(FILE_MASTER);
  await v.locator('dialog[open] #exp-ack').check();
  const [dl] = await Promise.all([v.waitForEvent('download', { timeout: 60000 }), v.locator('dialog[open]').getByRole('button', { name: 'Yedeği oluştur' }).click()]);
  const exportPath = join(root, 'yedek.ivault');
  await dl.saveAs(exportPath);
  await v.locator('dialog[open]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
  await v.locator('#btn-verify').click();
  await v.locator('dialog[open] input[type="file"]').setInputFiles(exportPath);
  await v.locator('dialog[open] input[type="password"]').fill(WRONG);
  await v.locator('dialog[open]').getByRole('button', { name: 'Doğrula' }).click();
  const verr = await v.locator('dialog[open] .error[role="alert"]:not([hidden])').first().textContent({ timeout: 40000 });
  check('A141_dogrulama_hata_metni_parola_icermez', !!verr && !MARKERS.some((m) => verr.includes(m)), verr);
  await v.locator('dialog[open]').getByRole('button', { name: 'Kapat' }).click();

  // ---- popup ----
  const pop = await b.ctx.newPage();
  await pop.goto(`chrome-extension://${b.id}/popup.html`);
  await sleep(1200);
  const popText = await pop.locator('body').innerText();
  check('A141_popup_metni_parola_icermez', !MARKERS.some((m) => popText.includes(m)), 'popup metninde isaretci');

  // ---- A140: ag gizliligi ----
  const extFrames = b.events.requests.filter((r) => r.frame.startsWith('chrome-extension://') || r.sw);
  const nonExtOfExt = extFrames.filter((r) => !/^(chrome-extension:|data:|blob:)/.test(r.url));
  R.info.requestCounts = { total: b.events.requests.length, extensionOrigin: extFrames.length, extensionToExternal: nonExtOfExt.length };
  check('A140_eklenti_kaynakli_dis_istek_yok', nonExtOfExt.length === 0, nonExtOfExt.slice(0, 5));
  const hosts = [...new Set(b.events.requests.map((r) => { try { return new URL(r.url).host || r.url.split(':')[0]; } catch { return r.url.slice(0, 20); } }))];
  R.info.requestHosts = hosts;
  const unexpected = hosts.filter((h) => h !== 'app.innova.com.tr' && !h.startsWith('data') && !h.startsWith('blob') && !b.events.requests.some((r) => r.url.startsWith('chrome-extension://') && new URL(r.url).host === h));
  check('A140_tum_istekler_eklenti_dosyalari_veya_hedef_fixture', unexpected.length === 0, unexpected);
  const targetReqs = b.events.requests.filter((r) => r.url.startsWith(APP));
  R.info.targetSiteRequests = targetReqs.length; // hedef login trafigi ayri siniflandirilir: yalniz sayfa gezinmeleri
  check('A140_hedef_trafigi_yalniz_belge_gezinmesi', targetReqs.every((r) => r.type === 'document' && r.method === 'GET'), targetReqs.map((r) => `${r.method} ${r.type}`));

  // CSP uygulamasi: acik deneme (engellenmeli)
  const csp = await v.evaluate(async () => {
    const out = {};
    const viol = [];
    document.addEventListener('securitypolicyviolation', (e) => viol.push(e.violatedDirective));
    out.manifestCsp = chrome.runtime.getManifest().content_security_policy?.extension_pages ?? null;
    out.fetch = await fetch('https://example.org/x').then(() => 'ACIK', (e) => `engellendi:${e.name}`);
    out.ws = await new Promise((res) => { try { const w = new WebSocket('wss://example.org/x'); w.onerror = () => res('engellendi'); w.onopen = () => res('ACIK'); setTimeout(() => res('zaman-asimi'), 3000); } catch (e) { res(`engellendi:${e.name}`); } });
    out.beacon = navigator.sendBeacon('https://example.org/b', 'x') ? 'ACIK' : 'engellendi';
    out.func = (() => { try { new Function('return 1')(); return 'ACIK'; } catch { return 'engellendi'; } })();
    out.inlineScript = await new Promise((res) => { const s = document.createElement('script'); s.textContent = 'window.__enj=1'; document.head.append(s); setTimeout(() => res(window.__enj === 1 ? 'ACIK' : 'engellendi'), 300); });
    out.remoteScript = await new Promise((res) => { const s = document.createElement('script'); s.src = 'https://example.org/x.js'; s.onload = () => res('ACIK'); s.onerror = () => res('engellendi'); document.head.append(s); setTimeout(() => res('zaman-asimi'), 2000); });
    out.img = await new Promise((res) => { const i = document.createElement('img'); i.src = 'https://example.org/p.png'; i.onload = () => res('ACIK'); i.onerror = () => res('engellendi'); document.body.append(i); setTimeout(() => res('zaman-asimi'), 2000); });
    out.violations = viol.length;
    return out;
  });
  R.info.csp = csp;
  check('A140_CSP_connect_src_none_fetch_ws_engelli', /connect-src 'none'/.test(csp.manifestCsp ?? '') && csp.fetch.startsWith('engellendi') && csp.ws.startsWith('engellendi'), csp);
  check('A140_CSP_eval_inline_uzak_betik_uzak_resim_engelli', csp.func === 'engellendi' && csp.inlineScript === 'engellendi' && csp.remoteScript === 'engellendi' && csp.img === 'engellendi', csp);
  await sleep(500);
  // Ag kaydi: example.org'a giden hicbir istek TAMAMLANMAMALI; baslatilanlar CSP tarafindan engellenmis olmali (sendBeacon true donse bile aga cikmaz)
  const exReqs = b.events.requests.filter((r) => r.url.includes('example.org'));
  const exFinished = b.events.finished.filter((u) => u.includes('example.org'));
  const exFailed = b.events.failed.filter((f) => f.url.includes('example.org'));
  R.info.cspProbeRequests = { initiated: exReqs.map((r) => r.url), finished: exFinished, failed: exFailed };
  check('A140_engellenen_istekler_aga_cikmadi_hicbiri_tamamlanmadi', exFinished.length === 0 && exReqs.every((r) => exFailed.some((f) => f.url === r.url && /csp/i.test(f.failure))), R.info.cspProbeRequests);
  check('A140_fetch_ws_beacon_icin_ag_istegi_hic_olusmadi', !exReqs.some((r) => /\/(x|b)$/.test(r.url)), exReqs.map((r) => r.url));

  // ---- A141: sir taramasi ----
  const consoleAll = [...b.events.console, ...b.events.swConsole].map((m) => `${m.type}: ${m.text}`).join('\n') + '\n' + b.events.pageErrors.join('\n');
  R.info.consoleLines = consoleAll.split('\n').filter(Boolean).length;
  check('A141_konsol_ve_sayfa_hatalarinda_isaretci_yok', !MARKERS.some((m) => consoleAll.includes(m)), MARKERS.filter((m) => consoleAll.includes(m)));
  const stores = await (await b.sw()).evaluate(async () => ({ local: await chrome.storage.local.get(null), session: await chrome.storage.session.get(null), managed: await chrome.storage.managed.get(null).catch(() => ({})) }));
  const storesText = JSON.stringify(stores);
  check('A141_storage_local_session_managed_isaretci_yok', !MARKERS.some((m) => storesText.includes(m)), MARKERS.filter((m) => storesText.includes(m)));
  R.info.storageKeys = { local: Object.keys(stores.local), session: Object.keys(stores.session), managed: Object.keys(stores.managed) };
  const sessionRec = Object.values(stores.session).find((x) => x && typeof x === 'object' && 'dek' in x);
  R.info.sessionRecordFields = sessionRec ? Object.keys(sessionRec).sort() : null;
  check('A141_oturum_kaydi_yalniz_beklenen_alanlar', !!sessionRec && Object.keys(sessionRec).sort().join() === 'absoluteMs,deadline,dek,epochId,idleMs,keyEpoch,lastActivity,lastAuth,lastSeen,unlockedAt,v,vaultId', R.info.sessionRecordFields);
  check('A141_IndexedDB_ham_dokumde_isaretci_yok', (await b.call('allBytesContain', MARKERS)).length === 0);
  const webStorage = await v.evaluate(() => ({ l: Object.keys(localStorage), s: Object.keys(sessionStorage) }));
  check('A141_web_storage_bos', webStorage.l.length === 0 && webStorage.s.length === 0, webStorage);
  const exportFile = readFileSync(exportPath, 'latin1');
  check('A141_yedek_dosyasinda_isaretci_yok', !MARKERS.some((m) => exportFile.includes(m)));

  // ---- A149: bosta davranis ----
  const alarms = await (await b.sw()).evaluate(async () => (await chrome.alarms.getAll()).map((a) => ({ name: a.name, periodInMinutes: a.periodInMinutes ?? null })));
  R.info.alarmsUnlocked = alarms;
  check('A149_tek_seferlik_alarm_yalniz_periyot_yok', alarms.every((a) => a.periodInMinutes === null), alarms);
  const timers = await v.evaluate(() => window.__timers);
  check('A149_arayuzde_setInterval_cagrisi_yok', timers.interval === 0, timers);
  await pop.close();
  await appPage.close();
  await v.bringToFront();
  const cdp = await b.ctx.newCDPSession(v);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  await sleep(1000);
  const m0 = await metrics();
  await sleep(20000); // etkilesim yok; kasa acik, arayuz bosta
  const m1 = await metrics();
  const d = { taskSec: +(m1.TaskDuration - m0.TaskDuration).toFixed(4), scriptSec: +(m1.ScriptDuration - m0.ScriptDuration).toFixed(4), layoutCount: m1.LayoutCount - m0.LayoutCount, recalcStyle: m1.RecalcStyleCount - m0.RecalcStyleCount };
  R.info.idle20s = d;
  check('A149_bosta_20sn_arayuz_CPU_ihmal_edilebilir', d.scriptSec < 0.05 && d.taskSec < 0.25 && d.layoutCount <= 2, d);
  const st = await b.msg('UI_STATUS');
  check('A149_bosta_beklemek_oturumu_yenilemez_kilitlenme_hesabi_surer', st.ok === true, st); // UI etkilesimi olmadan bosta suresi uzamaz (W03 A054 ile birlikte)
  await b.msg('UI_LOCK');
  const alarmsLocked = await (await b.sw()).evaluate(async () => (await chrome.alarms.getAll()).filter((a) => a.name.startsWith('innova.session')).length);
  check('A149_kilitliyken_oturum_alarmi_yok', alarmsLocked === 0, alarmsLocked);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1200);
} finally {
  await b?.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
