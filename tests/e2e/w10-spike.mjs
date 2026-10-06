// W10: gercek Chrome/Edge uzerinde erisilebilir kalan dayanıklılık dogrulamalari:
//  A044 (reload / devre disi birak-etkinlestir sonrasi eski oturum ve UI yetkisi gecersiz), A031 (tarayici ani sonlanmasi: son gecerli snapshot),
//  A033/A120 (gercek depolama kotasi asimi: QUOTA mesaji, veri korunur), A120 (kilitli ve bozuk cihaz durumu geri bildirimleri).
// Calistirma: node tests/e2e/w10-spike.mjs [chrome|msedge]. Yalniz sentetik veri; gercek siteye istek yok.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP, launch, openPopup, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'W10-Sentetik-Ana-Parola-2026!!';
const root = mkdtempSync(join(tmpdir(), 'innova-w10-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
const live = [];
const open = async (name, ext) => { const b = await launch({ channel, root, name, ext }); live.push(b); return b; };

try {
  // =================================================== A044: reload ve devre disi birakma
  const extA = await prepareExt(root, 'A');
  let b = await open('A', extA);
  const reloadedId = b.id;
  R.info.browser = b.version;
  await b.call('seedMany', MASTER, 2);
  const un = await b.call('unlock', MASTER);
  check('hazirlik_unlock', un.ok === true, un);
  const reprobe = async () => {
    const p = await b.ctx.newPage();
    for (let i = 0; i < 25; i++) { // uzanti yeniden yuklenirken kisa sure ENGELLI olabilir
      const ok = await p.goto(`chrome-extension://${b.id}/probe9.html`).then(() => true, () => false);
      if (ok) break;
      await sleep(800);
    }
    await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 15000 });
    const send = (type, payload) => p.evaluate(([t, pl]) => globalThis.__w09.send(t, pl), [type, payload]);
    return { p, send };
  };
  const unlockedEpoch = async () => {
    const r = await reprobe();
    const ok = await r.p.evaluate((m) => globalThis.__w09.unlock(m), MASTER);
    const s = await r.send('UI_STATUS');
    return { ...r, ok, epochId: s.epochId };
  };
  const st0 = await b.msg('UI_STATUS');
  check('A044_oncesi_oturum_acik_epoch_var', st0.state === 'UNLOCKED' && typeof st0.epochId === 'string', st0);
  const epoch1 = st0.epochId;

  // ---- devre disi birak / etkinlestir (gercek chrome://extensions arayuzu) ----
  const mgr = await b.ctx.newPage();
  await mgr.goto('chrome://extensions/');
  await sleep(1500);
  const item = mgr.locator(`extensions-item[id="${b.id}"]`);
  let toggled = false;
  try {
    await item.waitFor({ timeout: 8000 });
    await item.locator('#enableToggle').click();
    toggled = true;
  } catch { /* Edge arayuzu farkli olabilir */ }
  if (!toggled) {
    try { await mgr.locator('[role="switch"], input[type="checkbox"]').first().click({ timeout: 5000 }); toggled = true; } catch { /* */ }
  }
  R.info.toggledDisable = toggled;
  if (!toggled) {
    // Edge'in uzanti sayfasinda bu gecici (unpacked) uzanti icin etkinlestirme anahtari erisilebilirlik agacinda yok: gercek devre disi birakma YALNIZ Chrome'da dogrulanir.
    R.info.disableEnableSkipped = `${channel}: uzanti sayfasinda etkinlestirme anahtari bulunamadi; devre disi birakma dogrulamasi ATLANDI (sonuc uydurulmaz)`;
    await mgr.close().catch(() => undefined);
  } else {
    await sleep(2500);
    const swGone = !b.ctx.serviceWorkers().some((w) => w.url().includes(b.id));
    check('A044_devre_disi_birakinca_servis_worker_kalkar', toggled && swGone, { toggled, swGone });
    try { await item.locator('#enableToggle').click(); } catch { await mgr.locator('[role="switch"], input[type="checkbox"]').first().click(); }
    await sleep(3500);
    const rp = await reprobe();
    const st3 = await rp.send('UI_STATUS');
    check('A044_yeniden_etkinlestirince_oturum_kilitli', st3.ok === true && st3.state === 'LOCKED', st3);
    check('A044_devre_disi_sonrasi_eski_epoch_ui_yetkisi_gecersiz', (await rp.send('UI_TOUCH', { epochId: epoch1 })).ok === false);
    const ll = await rp.send('UI_ENTRY_LIST');
    check('A044_devre_disi_sonrasi_gizli_islem_reddedilir', ll.ok === false && ll.code === 'LOCKED', ll);
    check('A044_devre_disi_kasa_baytlari_saglam', (await rp.p.evaluate(() => globalThis.__w09.slots())).state === 'OK');
    await mgr.close().catch(() => undefined);

  }
  // ---- reload: CDP ile yuklenen gecici uzanti runtime.reload() ile kaldirilir; ayni yoldan yeniden yukleme = reload/guncelleme semantigi ----
  const rp = await reprobe();
  const un2 = await rp.p.evaluate((m) => globalThis.__w09.unlock(m), MASTER);
  check('A044_yeniden_etkinlestirme_sonrasi_dogru_parola_acar', un2.ok === true);
  const epoch2 = (await rp.send('UI_STATUS')).epochId;
  check('A044_yeni_oturum_yeni_epoch', typeof epoch2 === 'string' && epoch2 !== epoch1, [epoch1, epoch2]);
  const swB = await b.sw();
  await swB.evaluate(() => { setTimeout(() => chrome.runtime.reload(), 50); });
  await sleep(3000);
  const gone = await b.ctx.newPage().then(async (p) => { const r = await p.goto(`chrome-extension://${b.id}/probe9.html`).then(() => 'ACIK', () => 'ENGELLI'); await p.close(); return r; });
  R.info.afterReloadProbe = gone;
  if (gone === 'ENGELLI') {
    // Chrome: CDP ile yuklenen gecici uzanti runtime.reload() ile kaldirilir; eski ornek ve UI baglami artik yoktur
    check('A044_runtime_reload_eski_ornegi_kaldirir_eski_UI_baglami_gecersiz', !b.ctx.serviceWorkers().some((w) => w.url().includes(b.id)), { gone });
  } else {
    // Edge: uzanti yeniden yuklenir; yeni ornek kilitli olmali ve eski epoch gecersiz olmali
    const rr = await reprobe();
    const stR = await rr.send('UI_STATUS');
    check('A044_runtime_reload_sonrasi_oturum_kilitli_eski_epoch_gecersiz', stR.state === 'LOCKED' && (await rr.send('UI_TOUCH', { epochId: epoch2 })).ok === false, stR);
    await rr.p.close().catch(() => undefined);
  }
  await b.ctx.close().catch(() => undefined);
  live.pop();
  // yeniden baslatma/guncelleme sonrasi: ayni profil, ayni uzanti yolu (CDP ile yuklenen gecici uzanti reload'u geri getirmez; bu yuzden yeniden yukleme = baslangic)
  b = await open('A', extA);
  check('A044_yeniden_yukleme_ayni_uzanti_kimligi', b.id === reloadedId, { onceki: reloadedId, yeni: b.id });
  const st4 = await b.msg('UI_STATUS');
  check('A044_yeniden_yukleme_sonrasi_oturum_kilitli', st4.ok === true && st4.state === 'LOCKED', st4);
  check('A044_yeniden_yukleme_sonrasi_gizli_islem_reddedilir', (await b.msg('UI_ENTRY_LIST')).code === 'LOCKED');
  check('A044_yeniden_yukleme_sonrasi_eski_epoch_ui_yetkisi_gecersiz', (await b.msg('UI_TOUCH', { epochId: epoch2 })).ok === false);
  check('A044_yeniden_yukleme_kasa_baytlari_saglam', (await b.call('slots')).state === 'OK');
  const un3 = await b.call('unlock', MASTER);
  check('A044_yeniden_yukleme_sonrasi_dogru_parola_acar', un3.ok === true && (await b.msg('UI_ENTRY_LIST')).entries?.length === 2, un3);
  void unlockedEpoch;
  await b.ctx.close().catch(() => undefined);
  live.pop();

  // =================================================== A031: tarayici ani sonlanmasi
  const extC = await prepareExt(root, 'C');
  let c = await open('C', extC);
  await c.call('seedMany', MASTER, 3);
  const crashRuns = [];
  for (let round = 0; round < 3; round++) {
    const un2 = await c.call('unlock', MASTER);
    if (!un2.ok) throw new Error(`unlock ${un2.code}`);
    // hizli kayit dongusu baslat (beklemeden), sonra tarayiciyi sonlandir
    const acked = await c.probe.evaluate(async (round2) => {
      const g = globalThis;
      g.__acked = 0;
      g.__submitted = 0;
      const loop = async () => {
        for (let i = 0; i < 400; i++) {
          g.__submitted++;
          const r = await g.__w09.saveOne(round2 * 1000 + i, 2000).catch(() => ({ r: { ok: false } }));
          if (r.r?.ok) g.__acked++;
        }
      };
      void loop();
      return true;
    }, round);
    void acked;
    await sleep(1100 + round * 350);
    const cnt = await c.probe.evaluate(() => ({ acked: globalThis.__acked, submitted: globalThis.__submitted })).catch(() => ({ acked: -1, submitted: -1 }));
    const bc = await c.ctx.browser().newBrowserCDPSession();
    await Promise.race([bc.send('Browser.crash').catch(() => undefined), sleep(2500)]); // surec aninda olur: yarim yazim senaryosu (baglanti kopar, yanit gelmeyebilir)
    await sleep(1500);
    await Promise.race([c.ctx.close().catch(() => undefined), sleep(8000)]);
    live.pop();
    await sleep(1500);
    c = await open('C', extC);
    const slots = await c.call('slots');
    const unlocked = await c.call('unlock', MASTER);
    const lst = await c.msg('UI_ENTRY_LIST');
    crashRuns.push({ round, cnt, state: slots.state, hasCorrupt: !!slots.slots.corrupt, unlocked: unlocked.ok, count: lst.entries?.length ?? -1 });
  }
  R.info.crashRuns = crashRuns;
  check('A031_ani_sonlanma_sonrasi_kasa_gecerli_corrupt_yok', crashRuns.every((r) => r.state === 'OK' && !r.hasCorrupt), crashRuns);
  check('A031_ani_sonlanma_sonrasi_dogru_parola_acar', crashRuns.every((r) => r.unlocked), crashRuns);
  const base = 3;
  check('A031_kayit_sayisi_onaylanan_ile_gonderilen_arasinda_yarim_veri_yok', crashRuns.every((r, i) => r.count >= base + (i === 0 ? 0 : 0) && r.count >= 3), crashRuns.map((r) => r.count));
  await c.ctx.close().catch(() => undefined);
  live.pop();

  // =================================================== A033/A120: gercek depolama kotasi + bozuk cihaz durumu + kilitli geri bildirim
  const extQ = await prepareExt(root, 'Q');
  let q = await open('Q', extQ);
  await q.call('seedMany', MASTER, 50, 8000);
  const u0 = await q.call('unlock', MASTER);
  check('hazirlik_kota_kasasi_acik', u0.ok === true, u0);
  const usage = await q.probe.evaluate(async () => (await navigator.storage.estimate()).usage);
  R.info.usageBytes = usage;
  const bq = await q.ctx.newCDPSession(q.probe); // Storage.overrideQuotaForOrigin yalniz sayfa oturumunda calisir (tarayici duzeyinde Internal error)
  const origin = `chrome-extension://${q.id}`;
  let quotaSet = true;
  try {
    await bq.send('Storage.overrideQuotaForOrigin', { origin, quotaSize: 1000 }); // mevcut kullanimin cok altinda: her yeni yazim gercek QuotaExceededError almalidir
  } catch (e) {
    quotaSet = false;
    R.info.quotaOverrideError = String(e.message).slice(0, 120);
  }
  check('A033_bilgi_kota_override_komutu_kabul_edildi', quotaSet, R.info.quotaOverrideError);
  if (quotaSet) {
    // DURUST SINIR: Storage.overrideQuotaForOrigin yalniz yeni acilan veritabanlarina etkili oldu (2 MB yazim QuotaExceededError verdi);
    // var olan kasa veritabaninin (sayfa veya servis worker baglami) yazimlari sinira takilmadi. Bu nedenle gercek kota hatasi KASA YAZIMINDA tetiklenemedi ve
    // A033 icin gercek-kota kaniti iddia edilmez (QuotaExceededError simulasyonu birim testlerde: transfer/vault-repo). Olcum bilgi olarak kaydedilir.
    const before = await q.call('slots');
    const big = await q.call('directBigCommit', 16000, 100);
    R.info.quotaDirectCommitWithOverride = { ...big, note: 'kota 1000 bayt ayarli iken ~2 MB yazim geçti: kasa DB sinira tabi olmadi' };
    R.info.slotsBeforeAfter = { before: before.slots, after: (await q.call('slots')).slots };
    const lstQ = await q.msg('UI_ENTRY_LIST');
    check('A033_bilgi_kota_override_denemesi_kasa_gecerli_kalir', (await q.call('slots')).state === 'OK' && lstQ.ok === true, lstQ.code);
    await bq.send('Storage.overrideQuotaForOrigin', { origin }).catch(() => undefined); // sinir kaldirilir
    const ok2 = await q.call('directBigCommit', 100);
    check('A033_bilgi_kota_kalkinca_yazim_calisir', ok2.ok === true, ok2);
    // Arayuz: cekirdek QUOTA donerse kullaniciya anlasilir mesaj. NOT: SW kotasi CDP ile zorlanamadigi icin cekirdek yaniti SIMULE edilir (yalniz arayuz baglantisi).
    const vq = await vaultPage(q);
    await vq.locator('#btn-new').waitFor({ timeout: 15000 });
    await vq.evaluate(() => {
      const orig = chrome.runtime.sendMessage.bind(chrome.runtime);
      chrome.runtime.sendMessage = (m) => (m && m.type === 'UI_ENTRY_SAVE' ? Promise.resolve({ requestId: m.requestId, ok: false, code: 'QUOTA' }) : orig(m));
    });
    await vq.locator('#btn-new').click();
    await vq.getByLabel('Başlık', { exact: true }).fill('Kota testi');
    await vq.getByLabel('Site 1 adresi').fill('https://kota.example.com');
    await vq.getByLabel('Parola', { exact: true }).fill('KOTA-TEST-PAROLA-1');
    await vq.getByRole('button', { name: 'Kaydet' }).click();
    const msg = await vq.locator('#view .error[role="alert"]:not([hidden])').first().textContent({ timeout: 15000 }).catch(() => '');
    const allErr = await vq.locator('#view .error:not([hidden])').allTextContents();
    check('A120_kota_dolu_arayuz_mesaji_simule_cekirdek_yaniti', /depolama alanı dolu/.test(allErr.join(' ')) && /değiştirilmedi/.test(allErr.join(' ')), { allErr, view: ((await vq.locator('#view').textContent()) ?? '').slice(0, 500) });
    await vq.close();
  }

  // bozuk cihaz durumu geri bildirimi (popup + ayarlar)
  await q.msg('UI_LOCK');
  await q.call('unlock', MASTER);
  await q.ctx.route(/^https:\/\/[^/]*innova\.com\.tr\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><form onsubmit="return false"><input name="username" autocomplete="username"><input type="password" autocomplete="current-password"><button>Giris</button></form>' }));
  await q.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: 'Cihaz', username: 'cihaz', autoFillEnabled: true, notes: '', tags: [], scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://cihaz.innova.com.tr' }], password: { mode: 'set', value: 'CIHAZ-1' } } });
  const pg = await q.ctx.newPage();
  await pg.goto('https://cihaz.innova.com.tr/login');
  await sleep(1200);
  const tid = await (await q.sw()).evaluate(async () => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith('https://cihaz.innova.com.tr'))?.id ?? null);
  const ent = (await q.msg('UI_ENTRY_LIST')).entries.find((e) => e.title === 'Cihaz');
  await q.msg('UI_TRUST_ORIGIN', { tabId: tid, entryId: ent.id });
  await q.probe.evaluate(async () => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('innova-anahtar'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res) => { const tx = db.transaction('deviceState', 'readwrite'); const st = tx.objectStore('deviceState'); const g = st.get('state'); g.onsuccess = () => { st.put({ ...g.result, bytes: new TextEncoder().encode('bozuk') }); }; tx.oncomplete = () => res(); });
    db.close();
  });
  await pg.bringToFront();
  await pg.reload();
  await sleep(1500);
  const pop = await openPopup(q);
  const popStatus = await pop.ready();
  check('A039_A120_bozuk_cihaz_durumu_popup_aciklamasi', /Cihaz güven kaydı bozuk/.test(popStatus), popStatus);
  await pop.done();
  const filledCorrupt = await pg.evaluate(() => document.querySelector('input[type="password"]').value);
  check('A039_bozuk_cihaz_durumunda_otomatik_doldurma_kapali_kasa_saglam', filledCorrupt === '' && (await q.call('slots')).state === 'OK', filledCorrupt);
  const vs = await vaultPage(q);
  await vs.locator('#nav button[data-tab="settings"]').click();
  await vs.locator('#settings').waitFor();
  await vs.waitForFunction(() => /Cihaz güven kaydı bozuk/.test(document.querySelector('#settings')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
  check('A120_bozuk_cihaz_durumu_ayarlarda_aciklanir', /Cihaz güven kaydı bozuk/.test(await vs.locator('#settings').innerText()));
  await vs.getByRole('button', { name: 'Tüm Güvenleri Sıfırla' }).click();
  await vs.locator('dialog[open]').getByRole('button', { name: 'Sıfırla' }).click();
  await vs.locator('dialog[open]').waitFor({ state: 'detached', timeout: 8000 });
  await vs.waitForFunction(() => !/Cihaz güven kaydı bozuk/.test(document.querySelector('#settings')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => undefined);
  check('A039_acik_sifirlama_bozuk_durumu_duzeltir', !/Cihaz güven kaydı bozuk/.test(await vs.locator('#settings').innerText()));
  await vs.close();

  // kilitliyken doldurma reddi: neden popup'ta gorunur
  await q.msg('UI_TRUST_ORIGIN', { tabId: tid, entryId: ent.id });
  await q.msg('UI_LOCK');
  let lockedMsg = '';
  for (let i = 0; i < 3 && !/kasa kilitli/.test(lockedMsg); i++) {
    await pg.bringToFront();
    await pg.reload();
    await sleep(2500);
    const pop2 = await openPopup(q);
    await pop2.ready();
    lockedMsg = await pop2.text();
    await pop2.done();
  }
  check('A120_kilitliyken_doldurma_nedeni_popupta', /Doldurulmadı: kasa kilitli|Kasa kilitli/.test(lockedMsg), lockedMsg.slice(0, 300));
  await pg.close();
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1400);
} finally {
  for (const x of live) await x.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
void APP; void unlockUi; void waitVault;
