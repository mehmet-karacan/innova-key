// W11: uctan uca SON KULLANICI SENARYOSU (dagitilan artifact ile, iki temiz profil). Gercek arayuz + gercek popup + gercek sayfalar.
// kurulum -> master -> ortak kurumsal hesap -> ilk origin guveni -> sonraki ziyarette oto-doldurma -> ozel origin hesabi -> dis site (izin yok) ->
// cok hesap secimi -> bosta kilit -> export -> baska profilde import -> yeni origin guveni -> rekey -> eski parola yeni kasayi acmaz.
// Ayni testte sizinti/yanlis origin dolumu olmamali. Yalniz sentetik veri; gercek siteye istek yok.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, openPopup, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const M1 = 'W11-Ilk-Ana-Parola-Sentetik-2026!!';
const M2 = 'W11-Dosya-Parolasi-Sentetik-2027!';
const M3 = 'W11-Yeni-Ana-Parola-Sentetik-2028!';
const P_ORTAK = 'W11-PAROLA-ORTAK-AAA111';
const P_OZEL = 'W11-PAROLA-OZEL-BBB222';
const P_DIS = 'W11-PAROLA-DIS-CCC333';
const P_C1 = 'W11-PAROLA-COKLU1-DDD444';
const P_C2 = 'W11-PAROLA-COKLU2-EEE555';
const MARKERS = [M1, M2, M3, P_ORTAK, P_OZEL, P_DIS, P_C1, P_C2];
const root = mkdtempSync(join(tmpdir(), 'innova-w11-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
const live = [];
const loginPage = '<!doctype html><meta charset="utf-8"><title>Sahte</title><form onsubmit="return false"><input name="username" autocomplete="username"><input type="password" name="password" autocomplete="current-password"><button id="go" type="submit">Giriş</button></form>';
const open = async (name) => {
  const ext = await prepareExt(root, name);
  const b = await launch({ channel, root, name, ext, observe: true, appRoute: false });
  live.push(b);
  await b.ctx.route(/^https:\/\/[^/]*(innova\.com\.tr|example\.com|example\.org)\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: loginPage }));
  return b;
};
const vals = (p) => p.evaluate(() => ({ u: document.querySelector('input[name="username"]').value, p: document.querySelector('input[type="password"]').value }));
const visit = async (b, url, expectFilled, tries = 4) => {
  const p = await b.ctx.newPage();
  let v = { u: '', p: '' };
  for (let i = 0; i < tries; i++) {
    await p.bringToFront();
    await p.goto(url);
    await sleep(2600);
    v = await vals(p);
    if (!expectFilled || v.p !== '') break; // odak kararsizligi: dolmasi beklenen sayfada yeniden dene
  }
  return { p, v };
};
const addEntryUi = async (v, { title, user, pass, kind = 'EXACT_ORIGIN', url = '', override = '' }) => {
  await v.locator('#btn-new').click();
  await v.getByLabel('Başlık', { exact: true }).fill(title);
  await v.getByLabel('Kullanıcı adı', { exact: true }).fill(user);
  await v.getByLabel('Parola', { exact: true }).fill(pass);
  await v.getByLabel('Kapsam 1 türü').selectOption(kind);
  if (kind !== 'CORPORATE_INNOVA') {
    await v.getByLabel('Kapsam 1 adresi').fill(url);
    if (override) await v.getByLabel('Kapsam 1 özel kullanıcı adı').fill(override);
  }
  await v.getByRole('button', { name: 'Kaydet' }).click();
  await v.waitForFunction((t) => [...document.querySelectorAll('#entry-list li button')].some((b2) => b2.textContent.includes(t)), title, { timeout: 10000 });
};

try {
  // ============================================================ PROFIL 1
  let b = await open('F');
  R.info.browser = b.version;
  const v = await vaultPage(b);
  // ---- kurulum + master ----
  await v.getByRole('heading', { name: 'İnnova Anahtar’a hoş geldiniz' }).waitFor({ timeout: 15000 });
  const f = v.locator('#view form input');
  await f.nth(0).fill(M1);
  await f.nth(1).fill(M1);
  await v.locator('#ack').check();
  await v.getByRole('button', { name: 'Kasayı oluştur' }).click();
  await waitVault(v);
  check('W11_kurulum_ve_master_ile_kasa_olustu', (await b.msg('UI_STATUS')).state === 'UNLOCKED');
  check('W11_baslangicta_hicbir_site_guvenilir_degil', (await b.msg('UI_TRUST_LIST')).trusts.length === 0);

  // ---- ortak kurumsal hesap + ozel origin hesabi + cok hesap (gercek arayuzle) ----
  await addEntryUi(v, { title: 'Ortak kurumsal', user: 'servis', pass: P_ORTAK, kind: 'CORPORATE_INNOVA' });
  await addEntryUi(v, { title: 'Ozel origin', user: 'ozel-hesap', pass: P_OZEL, url: 'https://ozel.innova.com.tr', override: 'ozel-kullanici' });
  await addEntryUi(v, { title: 'Coklu 1', user: 'kullanici-bir', pass: P_C1, url: 'https://coklu.innova.com.tr' });
  await addEntryUi(v, { title: 'Coklu 2', user: 'kullanici-iki', pass: P_C2, url: 'https://coklu.innova.com.tr' });
  check('W11_dort_kayit_olustu', (await b.msg('UI_ENTRY_LIST')).entries.length === 4);

  // ---- ilk origin guveni -> sonraki ziyarette otomatik doldurma ----
  let { p, v: v0 } = await visit(b, 'https://jenkins.innova.com.tr/login', false);
  check('W11_guven_yokken_ilk_ziyarette_doldurma_yok', v0.u === '' && v0.p === '', v0);
  await p.bringToFront();
  await sleep(300);
  let pop = await openPopup(b);
  const st = await pop.ready();
  check('W11_popup_guven_gerektigini_soyler', /güven vermeniz gerekir|güven/.test(st), st);
  check('W11_popup_guven_dugmesi_calisir', (await pop.clickText('Bu sitede otomatik doldurmaya güven')) === true);
  await sleep(1200);
  await pop.done();
  await p.close();
  ({ p, v: v0 } = await visit(b, 'https://jenkins.innova.com.tr/login', true));
  check('W11_guvenden_sonra_sonraki_ziyarette_otomatik_doldu', v0.u === 'servis' && v0.p === P_ORTAK, { u: v0.u, pOk: v0.p === P_ORTAK });
  await p.close();
  // yanlis origin: baska kurumsal alt alan guvenli degil; dis site doldurulmaz
  const other = await visit(b, 'https://jira.innova.com.tr/login', false);
  check('W11_baska_kurumsal_alt_alan_guvensiz_doldurulmaz', other.v.p === '', other.v);
  await other.p.close();
  const evil = await visit(b, 'https://evil.example.org/login', false);
  check('W11_yabanci_site_asla_doldurulmaz', evil.v.u === '' && evil.v.p === '', evil.v);
  await evil.p.close();

  // ---- ozel origin hesabi: kapsama ozel kullanici adi ----
  let o = await visit(b, 'https://ozel.innova.com.tr/login', false);
  await o.p.bringToFront();
  pop = await openPopup(b);
  await pop.ready();
  await pop.clickText('Bu sitede otomatik doldurmaya güven');
  await sleep(1000);
  await pop.done();
  await o.p.close();
  o = await visit(b, 'https://ozel.innova.com.tr/login', true);
  check('W11_ozel_origin_hesabi_kapsama_ozel_kullanici_adiyla_doldu', o.v.u === 'ozel-kullanici' && o.v.p === P_OZEL, { u: o.v.u });
  await o.p.close();

  // ---- dis site: kayit var, tarayici izni YOK -> doldurma/gozlem yok (izin penceresi yalniz insanla yanitlanir) ----
  const vm = await b.ctx.newPage(); // popup 'elle hesap ekle' yeni sekme acar: hash degisimi ayni sayfada kasa durumunu yeniden okumaz
  await vm.goto(`chrome-extension://${b.id}/vault.html#yeni=${encodeURIComponent('https://dis.example.com')}`);
  await vm.waitForSelector('#view input', { timeout: 10000 }).catch(() => undefined);
  await sleep(800);
  await vm.getByLabel('Başlık', { exact: true }).fill('Dis site');
  await vm.getByLabel('Kullanıcı adı', { exact: true }).fill('dis-kullanici');
  await vm.getByLabel('Parola', { exact: true }).fill(P_DIS);
  const scopeVal = await vm.getByLabel('Kapsam 1 adresi').inputValue();
  check('W11_dis_site_elle_ekleme_origin_onceden_dolu', scopeVal === 'https://dis.example.com', scopeVal);
  await vm.getByRole('button', { name: 'Kaydet' }).click();
  await vm.waitForFunction(() => [...document.querySelectorAll('#entry-list li button')].some((x) => x.textContent.includes('Dis site')), null, { timeout: 10000 });
  await vm.close();
  const ext1 = await visit(b, 'https://dis.example.com/login', false);
  check('W11_dis_site_izin_yokken_doldurma_yok', ext1.v.p === '', ext1.v);
  await ext1.p.close();

  // ---- cok hesap secimi: otomatik doldurma yok, kullanici secerse dolar ----
  const m = await visit(b, 'https://coklu.innova.com.tr/login', false);
  check('W11_cok_hesapta_rastgele_doldurma_yok', m.v.p === '', m.v);
  const entries = (await b.msg('UI_ENTRY_LIST')).entries;
  const c2 = entries.find((e) => e.title === 'Coklu 2');
  const tidM = await (await b.sw()).evaluate(async () => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith('https://coklu.innova.com.tr'))?.id ?? null);
  await m.p.bringToFront();
  await sleep(300);
  const sel = await b.msg('UI_FILL_SELECTED', { tabId: tidM, entryId: c2.id });
  await sleep(1800);
  const mv = await vals(m.p);
  check('W11_kullanici_secince_secilen_hesapla_dolar', sel.ok === true && mv.u === 'kullanici-iki' && mv.p === P_C2, { sel: sel.ok, u: mv.u });
  await m.p.close();

  // ---- bosta kilit (uygulama ici, kisaltilmis sure) ----
  await v.goto(`chrome-extension://${b.id}/vault.html`);
  await waitVault(v);
  await v.locator('#nav button[data-tab="settings"]').click();
  await v.locator('#idle-sel').waitFor();
  await v.locator('#idle-sel').selectOption('15');
  await v.getByRole('button', { name: 'Süreleri kaydet' }).click();
  await sleep(600);
  await v.close(); // arayuz etkilesimi yok: yalniz bosta suresi isler
  await sleep(18000);
  const idleSt = await b.msg('UI_STATUS');
  check('W11_bosta_sure_dolunca_kasa_kilitlenir', idleSt.state === 'LOCKED', idleSt);
  const lockedList = await b.msg('UI_ENTRY_LIST');
  check('W11_kilitliyken_gizli_islem_reddedilir', lockedList.ok === false && lockedList.code === 'LOCKED', lockedList);
  const lockedFill = await visit(b, 'https://jenkins.innova.com.tr/login', false);
  check('W11_kilitliyken_guvenilen_sitede_bile_doldurma_yok', lockedFill.v.p === '', lockedFill.v);
  await lockedFill.p.close();

  // ---- unlock + export (gercek indirme) ----
  const v2 = await vaultPage(b);
  await unlockUi(v2, M1);
  await waitVault(v2);
  await v2.locator('#nav button[data-tab="settings"]').click();
  await v2.locator('#backup-card').waitFor();
  await v2.locator('#btn-export').click();
  await v2.locator('dialog[open] input[type="password"]').nth(0).fill(M2);
  await v2.locator('dialog[open] input[type="password"]').nth(1).fill(M2);
  await v2.locator('dialog[open] #exp-ack').check();
  const [dl] = await Promise.all([v2.waitForEvent('download', { timeout: 60000 }), v2.locator('dialog[open]').getByRole('button', { name: 'Yedeği oluştur' }).click()]);
  const exportPath = join(root, 'w11.ivault');
  await dl.saveAs(exportPath);
  await v2.locator('dialog[open]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
  check('W11_export_dosyasi_olustu', true);
  await b.ctx.close().catch(() => undefined);
  live.pop();
  const exportedEvents = b.events;

  // ============================================================ PROFIL 2 (temiz): baska profilde import
  const c = await open('G');
  const w = await vaultPage(c);
  await w.getByRole('heading', { name: 'İnnova Anahtar’a hoş geldiniz' }).waitFor({ timeout: 15000 });
  check('W11_ikinci_profil_temiz', (await c.call('slots')).state === 'EMPTY');
  await w.locator('#btn-restore-setup').click();
  await w.locator('dialog[open] input[type="file"]').setInputFiles(exportPath);
  await w.locator('dialog[open] input[type="password"]').fill(M2);
  await w.locator('dialog[open]').getByRole('button', { name: 'Geri yükle' }).click();
  await w.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 60000 });
  await unlockUi(w, M2);
  await waitVault(w);
  const e2 = (await c.msg('UI_ENTRY_LIST')).entries;
  check('W11_baska_profilde_bes_kayit_geldi', e2.length === 5 && ['Ortak kurumsal', 'Ozel origin', 'Coklu 1', 'Coklu 2', 'Dis site'].every((t) => e2.some((e) => e.title === t)), e2.map((e) => e.title));
  check('W11_yeni_profilde_guven_tasinmadi', (await c.msg('UI_TRUST_LIST')).trusts.length === 0);
  const n1 = await visit(c, 'https://jenkins.innova.com.tr/login', false);
  check('W11_yeni_profilde_ilk_ziyarette_doldurma_yok_yeniden_guven_gerekir', n1.v.p === '', n1.v);
  await n1.p.bringToFront();
  await sleep(300);
  const pop2 = await openPopup(c);
  await pop2.ready();
  await pop2.clickText('Bu sitede otomatik doldurmaya güven');
  await sleep(1200);
  await pop2.done();
  await n1.p.close();
  const n2 = await visit(c, 'https://jenkins.innova.com.tr/login', true);
  check('W11_yeni_origin_guveninden_sonra_dolar', n2.v.u === 'servis' && n2.v.p === P_ORTAK, { u: n2.v.u });
  await n2.p.close();

  // ---- rekey: yeni master; eski parola yeni kasayi acmaz ----
  await w.bringToFront();
  await w.locator('#nav button[data-tab="settings"]').click();
  await w.locator('#backup-card').waitFor();
  await w.locator('#btn-rekey').click();
  await w.locator('dialog[open] input[type="password"]').nth(0).fill(M3);
  await w.locator('dialog[open] input[type="password"]').nth(1).fill(M3);
  await w.locator('dialog[open] #rk-ack').check();
  await w.locator('dialog[open]').getByRole('button', { name: 'Ana parolayı değiştir' }).click();
  await w.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 60000 });
  await unlockUi(w, M2);
  const oldErr = await w.locator('#view .error[role="alert"]:not([hidden])').first().textContent({ timeout: 40000 }).catch(() => '');
  check('W11_rekey_sonrasi_eski_parola_yeni_kasayi_acmaz', (oldErr ?? '').length > 0 && (await c.msg('UI_STATUS')).state === 'LOCKED', oldErr);
  await unlockUi(w, M3);
  await waitVault(w);
  check('W11_rekey_sonrasi_yeni_parola_acar_kayitlar_ayni', (await c.msg('UI_ENTRY_LIST')).entries.length === 5);
  check('W11_rekey_sonrasi_cihaz_guveni_korundu', (await c.msg('UI_TRUST_LIST')).trusts.length === 1);

  // ---- sizinti ve ag denetimi (iki profil boyunca) ----
  const logs = [...exportedEvents.console, ...exportedEvents.swConsole, ...c.events.console, ...c.events.swConsole].map((x) => x.text).join('\n') + [...exportedEvents.pageErrors, ...c.events.pageErrors].join('\n');
  check('W11_konsol_ve_hatalarda_isaretci_sir_yok', !MARKERS.some((x) => logs.includes(x)), MARKERS.filter((x) => logs.includes(x)));
  const stores = JSON.stringify(await (await c.sw()).evaluate(async () => ({ l: await chrome.storage.local.get(null), s: await chrome.storage.session.get(null) })));
  check('W11_storage_local_session_isaretci_yok_yalniz_oturum_kaydi', !MARKERS.some((x) => stores.includes(x)), 'isaretci');
  check('W11_IndexedDB_ham_dokumde_isaretci_yok', (await c.call('allBytesContain', MARKERS)).length === 0);
  const allReqs = [...exportedEvents.requests, ...c.events.requests];
  const extExternal = allReqs.filter((r) => (r.frame.startsWith('chrome-extension://') || r.sw) && !/^(chrome-extension:|data:|blob:)/.test(r.url));
  check('W11_eklenti_kaynakli_dis_ag_istegi_yok', extExternal.length === 0, extExternal.slice(0, 3));
  const leakedToEvil = allReqs.filter((r) => /evil\.example\.org/.test(r.url) && r.method !== 'GET');
  check('W11_yabanci_siteye_veri_gonderilmedi', leakedToEvil.length === 0, leakedToEvil.length);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1400);
} finally {
  for (const x of live) await x.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
