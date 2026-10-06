// W09b gercek tarayici olcumleri: performans (A148) ve buyuk kasa (A150). Calistirma: node tests/e2e/w09b-spike.mjs [chrome|msedge]
// Basari uydurulmaz: p50/p95, makine ve tarayici surumu kaydedilir; KDF maliyeti dusurulmez (gercek 64 MiB/t3/p4).
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, machine, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'W09b-Sentetik-Ana-Parola-2026!!';
const FILE_MASTER = 'W09b-Sentetik-Dosya-Parolasi-2027';
const NEW_MASTER = 'W09b-Sentetik-Yeni-Ana-Parola-2028';
const root = mkdtempSync(join(tmpdir(), 'innova-w09b-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };
const stat = (a) => ({ n: a.length, p50: Math.round(pct(a, 50)), p95: Math.round(pct(a, 95)), max: Math.round(Math.max(...a)) });
const profiles = [];
const open = async (name, extra = {}) => {
  const ext = await prepareExt(root, name);
  const b = await launch({ channel, root, name, ext, ...extra });
  profiles.push(b);
  return b;
};

try {
  // ===================================================== A148: 1.000 kayitlik kasa
  let b = await open('P1000');
  R.info.browser = b.version;
  R.info.machine = await machine();
  const seed = await b.call('seedMany', MASTER, 1000);
  R.info.seed1000 = seed;
  check('A148_1000_kayit_tohumlandi', seed.revision === 2 && seed.fileBytes > 100000, seed);

  const ul = await b.call('unlockTimes', MASTER, 12);
  R.info.unlock = { ...ul, note: 'KDF worker + core dogrulama + oturum yazimi; gercek Argon2id 64 MiB/t3/p4; ilk kosu soguk olabilir' };
  check('A148_unlock_p95_3sn_altinda_hedef_2sn_civari', ul.p95 <= 3000, ul);
  R.info.unlockMeetsTarget2s = ul.p95 <= 2000;

  const lt = await b.call('listTimes', 30);
  R.info.list1000 = lt;
  check('A148_1000_kayit_liste_p95_200ms_alti', lt.count === 1000 && lt.p95 < 200, lt);

  // arayuz aramasi: girdi -> iki rAF sonrasi cizim
  const v = await vaultPage(b);
  await v.locator('#lock-btn:not([hidden])').waitFor({ timeout: 25000 }).catch(async () => { await unlockUi(v, MASTER); await waitVault(v); });
  await v.locator('#q').waitFor({ timeout: 15000 });
  await v.waitForFunction(() => document.querySelectorAll('#entry-list li').length > 100, null, { timeout: 15000 }).catch(() => undefined);
  const search = await v.evaluate(async () => {
    const q = document.querySelector('#q');
    const queries = ['kayit 5', 'site9', 'kullanici1', 'zzzz', 'Sentetik', 'kayit 99', '@ornek', 'site5', 'is', ''];
    const ms = [];
    for (let r = 0; r < 3; r++) {
      for (const text of queries) {
        const t0 = performance.now();
        q.value = text;
        q.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
        ms.push(performance.now() - t0);
      }
    }
    return { ms, rows: document.querySelectorAll('#entry-list li').length };
  });
  R.info.uiSearch1000 = { ...stat(search.ms), finalRows: search.rows };
  check('A148_arayuz_arama_p95_200ms_alti', stat(search.ms).p95 < 200, R.info.uiSearch1000);

  // form kesfi ve doldurma gecikmesi
  await b.ctx.route('https://site5.innova.com.tr/**', (route) => {
    const heavy = new URL(route.request().url()).pathname === '/heavy';
    const filler = heavy ? Array.from({ length: 1500 }, (_, i) => `<div class="c${i}"><label>L${i}<input name="f${i}" type="text"></label><span>${'x'.repeat(40)}</span></div>`).join('') : '';
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><title>Site5</title><form onsubmit="return false"><input name="username" autocomplete="username"><input type="password" name="password" autocomplete="current-password"><button type="submit">Giriş</button></form>${filler}` });
  });
  const un = await b.call('unlock', MASTER);
  check('hazirlik_kilit_acik', un.ok === true, un);
  const probeList = (await b.msg('UI_ENTRY_LIST')).entries;
  const e5 = probeList.find((e) => e.title.startsWith('Kayit 5 '));
  const timings = [];
  const longtasks = { light: [], heavy: [] };
  const first = await b.ctx.newPage();
  await first.goto('https://site5.innova.com.tr/login');
  await sleep(1500);
  const tid = await (await b.sw()).evaluate(async () => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith('https://site5.innova.com.tr/login'))?.id ?? null);
  const tr = await b.msg('UI_TRUST_ORIGIN', { tabId: tid, entryId: e5.id });
  check('hazirlik_guven_verildi', tr.ok === true, tr);
  await first.close();
  for (const [kind, path] of [['light', '/login'], ['heavy', '/heavy']]) {
    for (let i = 0; i < 5; i++) {
      const p = await b.ctx.newPage();
      await p.addInitScript(() => { window.__lt = []; try { new PerformanceObserver((l) => window.__lt.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ type: 'longtask', buffered: true }); } catch { /* */ } });
      const t0 = Date.now();
      await p.bringToFront();
      await p.goto(`https://site5.innova.com.tr${path}`);
      let filled = false;
      for (let k = 0; k < 60 && !filled; k++) { filled = await p.evaluate(() => document.querySelector('input[type="password"]').value !== ''); if (!filled) await sleep(100); }
      if (kind === 'light') timings.push(Date.now() - t0);
      await sleep(800);
      longtasks[kind].push(...(await p.evaluate(() => window.__lt)));
      if (!filled) check(`A148_${kind}_doldurma_${i}`, false, 'dolmadi');
      await p.close();
    }
  }
  R.info.formFillLatency = { ...stat(timings), note: 'sayfa gezinmesi basindan alanin dolmasina (100 ms sorgu cozunurlugu, yonlendirme/route dahil)' };
  R.info.longTasks = { light: longtasks.light, heavy: longtasks.heavy };
  check('A148_form_dolumu_p95_5sn_alti', stat(timings).p95 < 5000, R.info.formFillLatency);
  check('A148_hafif_sayfada_50ms_ustu_ana_thread_gorevi_yok', longtasks.light.every((d) => d < 50), longtasks.light);
  R.info.heavyPageLongTasksOver50 = longtasks.heavy.filter((d) => d >= 50);
  await b.ctx.close();
  profiles.pop();

  // ===================================================== A150: 5.000 kayit
  b = await open('P5000');
  const seed5 = await b.call('seedMany', MASTER, 5000);
  R.info.seed5000 = seed5;
  check('A150_5000_kayit_tohumlandi', seed5.revision === 2 && seed5.fileBytes < 8 * 1024 * 1024, seed5);
  const ul5 = await b.call('unlockTimes', MASTER, 5);
  R.info.unlock5000 = ul5;
  const lt5 = await b.call('listTimes', 10);
  R.info.list5000 = lt5;
  check('A150_5000_kayit_acilis_ve_liste_calisir_veri_kaybi_yok', lt5.count === 5000, lt5);
  const ex = await b.call('exportTiming', FILE_MASTER);
  check('A150_5000_kayit_export_calisir', ex.ok === true && ex.entries === 5000, { ...ex, bytes: undefined });
  R.info.export5000 = { ms: ex.ms, b64Length: ex.b64Length };
  const ver = await b.call('verifyTiming', ex.bytes, FILE_MASTER);
  R.info.verify5000 = ver;
  check('A150_5000_kayit_yedek_dogrulama_acar', ver.ok === true && ver.entries === 5000, ver);
  const before = await b.call('slots');
  const over = await b.call('saveOne', 5000);
  R.info.overLimit = over.r;
  check('A150_5001_kayit_reddedilir', over.r.ok === false, over.r);
  const after = await b.call('slots');
  const lt5b = await b.call('listTimes', 3);
  check('A150_limit_asiminda_veri_kaybi_yok_kasa_ayni', lt5b.count === 5000 && JSON.stringify(before) === JSON.stringify(after), { before, after, count: lt5b.count });
  const rk = await b.call('rekeyTiming', NEW_MASTER);
  R.info.rekey5000 = rk;
  check('A150_5000_kayit_rekey_calisir', rk.ok === true, rk);
  const ul5b = await b.call('unlock', NEW_MASTER);
  const lt5c = await b.call('listTimes', 3);
  check('A150_rekey_sonrasi_yeni_parolayla_5000_kayit', ul5b.ok === true && lt5c.count === 5000, { ul5b, count: lt5c.count });
  R.info.heapAfter5000 = lt5c.heap;
  await b.ctx.close();
  profiles.pop();

  // ===================================================== A150: toplam boyut siniri (payload 4 MiB)
  b = await open('PBIG');
  const seedBig = await b.call('seedMany', MASTER, 240, 16000);
  R.info.seedBig = seedBig;
  check('A150_boyut_siniri_yakininda_kasa_olustu', seedBig.revision === 2, seedBig);
  const un2 = await b.call('unlock', MASTER);
  check('hazirlik_buyuk_kasa_acik', un2.ok === true, un2);
  let accepted = 0;
  let firstFail = null;
  for (let i = 0; i < 40 && !firstFail; i++) {
    const r = await b.call('saveOne', 100000 + i, 16000);
    if (r.r.ok) accepted++;
    else firstFail = r.r;
  }
  R.info.sizeLimit = { accepted, firstFail };
  check('A150_toplam_boyut_siniri_acik_hatayla_reddedilir', firstFail !== null && ['TOO_LARGE', 'LIMIT'].includes(firstFail.code), firstFail);
  const finalList = await b.call('listTimes', 2);
  check('A150_boyut_siniri_sonrasi_veri_kaybi_yok', finalList.count === 240 + accepted, { count: finalList.count, accepted });
  const sl = await b.call('slots');
  check('A150_boyut_siniri_sonrasi_kasa_gecerli', sl.state === 'OK', sl);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1200);
} finally {
  for (const p of profiles) await p.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
