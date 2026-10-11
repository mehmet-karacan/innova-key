// W09d: gercek eylem penceresi (popup) ve kasa arayuzu turu. Hem davranis dogrulamasi hem kapsam (A144) icin: popup'in tum durumlari,
// kaydetme onerisi paneli, elle ekleme, kurulum/kilit/duzenleyici dogrulama hatalari, uretici, ayarlar, guven yonetimi.
// Calistirma: node tests/e2e/w09d-spike.mjs [chrome|msedge]. Gercek siteye istek yok; yalniz sentetik veri.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, openPopup, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'W09d-Sentetik-Ana-Parola-2026!!';
const root = mkdtempSync(join(tmpdir(), 'innova-w09d-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
let b;

const page = (extra = '', action = '') => `<!doctype html><meta charset="utf-8"><title>Sahte</title><form id="f" ${action ? `action="${action}" method="post"` : 'onsubmit="return false"'}><input name="username" autocomplete="username"><input type="password" name="password" autocomplete="current-password"><button id="go" type="submit">Giriş</button></form>${extra}`;

try {
  const ext = await prepareExt(root, 'D');
  b = await launch({ channel, root, name: 'D', ext, appRoute: false });
  R.info.browser = b.version;
  await b.ctx.route(/^https:\/\/[^/]*innova\.com\.tr\//, (route) => {
    const u = new URL(route.request().url());
    const body = u.pathname === '/foreign' ? page('', 'https://evil.example.org/collect') : page();
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body });
  });
  await b.ctx.route(/^https:\/\/evil\.example\.org\//, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: page() }));

  // ---------- hazirlik: kasa + hesaplar ----------
  await b.call('seedMany', MASTER, 0);
  const un = await b.call('unlock', MASTER);
  check('hazirlik_unlock', un.ok === true, un);
  const save = async (title, user, pass, scopes, auto = true) => b.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title, username: user, autoFillEnabled: auto, notes: '', tags: [], scopes, password: { mode: 'set', value: pass } } });
  const exact = (o) => [{ type: 'EXACT_ORIGIN', origin: o }];
  const s1 = await save('AppAli', 'ali', 'D-PAROLA-ALI-1', exact('https://app.innova.com.tr'));
  const s2 = await save('AppVeli', 'veli', 'D-PAROLA-VELI-2', exact('https://app.innova.com.tr'));
  const s3 = await save('Solo', 'solo', 'D-PAROLA-SOLO-3', exact('https://solo.innova.com.tr'));
  const s4 = await save('Veto', 'veto', 'D-PAROLA-VETO-4', exact('https://veto.innova.com.tr'), false);
  check('hazirlik_hesaplar', [s1, s2, s3, s4].every((x) => x.ok === true), [s1, s2, s3, s4]);

  const open = async (url) => { const p = await b.ctx.newPage(); await p.goto(url); await sleep(1200); await p.bringToFront(); return p; };
  // gonderim sinyali -> core adayi olusturana kadar bekle (yavas/profilli kosularda sabit uyku yetmez)
  const waitCand = async (pg) => {
    for (let i = 0; i < 40; i++) {
      const tid = await (await b.sw()).evaluate(async (u) => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith(u))?.id ?? null, new URL(pg.url()).origin);
      const r = tid === null ? null : await b.msg('UI_CANDIDATE_LIST', { tabId: tid });
      if (r?.ok && r.candidates.length > 0) return;
      await sleep(250);
    }
  };
  // formu doldurup gonder; aday olusmazsa (yuk altinda icerik betigi/gec SW tepkisi) yeniden dene.
  // Deneme/bekleme bütcesi ortam duyarli: kapsam derlemesi (sourcemap + CDP profiler) SW'yi yavaslatir (PROD-052: retry sansar).
  const E2E_SLOW = !!process.env['INNOVA_COVERAGE_DIR'];
  const CAP_ATTEMPTS = E2E_SLOW ? 5 : 3;
  const CAP_POLLS = E2E_SLOW ? 40 : 16;
  const submitCapture = async (pg, user, pass) => {
    for (let attempt = 0; attempt < CAP_ATTEMPTS; attempt++) {
      await pg.fill('input[name="username"]', user);
      await pg.fill('input[name="password"]', pass);
      await pg.click('#go');
      const tid = await (await b.sw()).evaluate(async (u) => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith(u))?.id ?? null, new URL(pg.url()).origin);
      for (let i = 0; i < CAP_POLLS; i++) {
        const r = tid === null ? null : await b.msg('UI_CANDIDATE_LIST', { tabId: tid });
        if (r?.ok && r.candidates.length > 0) return;
        await sleep(250);
      }
    }
  };
  const popupOn = async (p) => { await p.bringToFront(); await sleep(250); const pop = await openPopup(b); const status = await pop.ready(); return { pop, status }; };
  // Render/store yarisi icin SEFFAF popup yeniden acma (PROD-052 retry sansar): kapsam/instrumented kosuda
  // SW yavaslayip ilk render'in aday listesi okumasi store yazimina (veya sekme baglaminin oturmasina)
  // ugrasabilir; panel "Bekleyen kayit onerisi yok" gosterirken probe store'da adayi DOGRULAMISTIR.
  // Panel bos VE probe store'da aday gordugunde popup EN COK 1 kez yeniden acilir; assertion gevsetilmez
  // (store'da da aday yoksa yeniden acma yok; kontrol icerigiyle FAIL kalir).
  const popReady = async (cur, p, label = '') => {
    const t = await cur.text();
    if (!/Bekleyen kayıt önerisi yok/.test(t)) return { pop: cur, status: t };
    const swk = await b.sw();
    const tabs = await swk.evaluate(async () => (await chrome.tabs.query({})).map((x) => ({ id: x.id, url: x.url, active: x.active, windowId: x.windowId })));
    const origin = new URL(p.url()).origin;
    const tid = tabs.find((x) => (x.url ?? '').startsWith(origin))?.id ?? null;
    const r = tid === null ? null : await b.msg('UI_CANDIDATE_LIST', { tabId: tid });
    if (!r?.ok || r.candidates.length === 0) {
      R.info[`popReady_${label}`] = { probeTabId: tid, candidates: r?.ok ? r.candidates.length : r?.code };
      return { pop: cur, status: t };
    }
    // Probe store'da aday var ama panel bos: bayat render. Popup'ı deterministik yeniden ac:
    // 1) kapsam anlik goruntusu + detach, 2) eski hedefi CDP ile KAPAT (odak-kaybi kapanmasi gecikse de bayat DOM'a baglanma yok),
    // 3) sayfa odaga alinir, 4) yeni popup (taze render -> taze aday okumasi).
    await cur.done();
    await cur.close();
    await p.bringToFront();
    const cdp2 = await b.ctx.browser().newBrowserCDPSession();
    for (let i = 0; i < 60; i++) {
      const open = (await cdp2.send('Target.getTargets').catch(() => null))?.targetInfos?.some((x) => x.url.endsWith('/popup.html')) ?? false;
      if (!open) break;
      await sleep(50);
    }
    const q = await openPopup(b);
    const qt = await q.ready();
    const probe2 = tid === null ? null : await b.msg('UI_CANDIDATE_LIST', { tabId: tid });
    const diag = await q.eval(`(() => {
      const send = (type, payload) => Promise.resolve(chrome.runtime.sendMessage({ protocolVersion: 1, requestId: \`d\${Date.now()}\`, type, ...(payload ? { payload } : {}) })).catch((e) => ({ ok: false, code: String(e && e.message) }));
      return (async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        const info = tab ? await send('UI_SITE_INFO', { tabId: tab.id }) : null;
        const cl = tab ? await send('UI_CANDIDATE_LIST', { tabId: tab.id }) : null;
        return { activeTabId: tab ? tab.id : null, activeTabUrl: tab ? (tab.url || '') : '', siteInfoOk: info ? info.ok : null, siteInfoOrigin: info && info.ok ? info.origin : null, siteInfoCode: info && !info.ok ? info.code : null, clOk: cl ? cl.ok : null, clCode: cl && !cl.ok ? cl.code : null, clN: cl && cl.ok ? (cl.candidates || []).length : null, panelEmpty: document.body.innerText.includes('Bekleyen kayıt önerisi yok') };
      })();
    })()`);
    diag.probeTabId = tid;
    diag.probeCandidates = probe2?.ok ? probe2.candidates.length : probe2?.code;
    R.info[`popReady_${label}`] = { ...diag, reopened: true };
    return { pop: q, status: qt };
  };

  // ---------- popup: belirsiz (iki hesap) ----------
  let p = await open('https://app.innova.com.tr/login');
  let { pop, status } = await popupOn(p);
  let txt = await pop.text();
  check('A111_popup_gercek_hedef_kalin_yazi_ve_kurumsal_not', txt.includes('https://app.innova.com.tr') && /kurumsal alan adı/.test(txt), txt.slice(0, 200));
  check('A067_popup_iki_hesapta_secim_gerektirir', /Birden fazla uygun hesap/.test(status), status);
  check('popup_hesap_listesi_iki_kayit', (await pop.eval("document.querySelectorAll('#liste li').length")) === 2);
  check('popup_elle_ekle_dugmesi_gorunur', (await pop.eval("!document.getElementById('elle').hidden")) === true);
  check('popup_kayit_onerisi_bolumu_bos_durum_metni', /Bekleyen kayıt önerisi yok/.test(txt), txt);
  const tabsBefore = b.ctx.pages().length;
  await pop.click('#elle');
  await sleep(1500);
  const manual = b.ctx.pages().find((x) => x.url().includes('/vault.html#yeni=') || x.url().includes('vault.html'));
  check('A108_elle_ekle_vault_sayfasini_acar', b.ctx.pages().length > tabsBefore, b.ctx.pages().map((x) => x.url()));
  await pop.done();
  await manual?.close();
  await p.close();

  // ---------- popup: guven ver + varsayilan ----------
  p = await open('https://solo.innova.com.tr/login');
  ({ pop, status } = await popupOn(p));
  // store yazimi ile render yarisi: probe store'da aday gosteriyorsa ve panel bos ise popup yeniden acilir (seffaf)
  ({ pop, status } = await popReady(pop, p, 'guven'));
  check('popup_tek_hesapta_guven_gerekir', /güven vermeniz gerekir/.test(status), status);
  const trustClicked = await pop.clickText('Bu Sitede Otomatik Doldurmaya Güven');
  R.info.trustClick = trustClicked;
  // trust onayi asenkron (send -> core kalici yazim -> re-render -> UI_SITE_STATUS): re-render biterken
  // DOM henuz eski durumdayken okunur. Durumun DEGISMESINI sinirli surede BEKLE (sabit uyku degil;
  // assertion degismez — trust kalici olmadiginda kontrol FAIL kalir).
  let trustApplied = false;
  for (let i = 0; i < 24 && !trustApplied; i++) {
    const s = await pop.text();
    trustApplied = !s.includes('Bu Sitede Otomatik Doldurmaya Güven') || /otomatik doldurulacak/.test(s);
    if (!trustApplied) await sleep(250);
  }
  // re-render (trust -> render -> UI_SITE_STATUS -> liste) yavas SW'de gecikir: buton gorunene kadar SINIRLI bekle
  // (sabit uyku degil; assertion degismez — buton hic gorunmezse kontrol FAIL kalir)
  let defBtn = false;
  for (let i = 0; i < 24 && !defBtn; i++) {
    defBtn = (await pop.eval("(() => [...document.querySelectorAll('button')].some((x) => x.textContent.includes('Varsayılan Yap')))()")) === true;
    if (!defBtn) await sleep(250);
  }
  status = await pop.ready();
  txt = await pop.text();
  check('popup_guven_verildi_bildirimi_ve_otomatik_doldurulacak', /Güven verildi|otomatik doldurulacak/.test(txt), txt);
  check('popup_varsayilan_yap_dugmesi_calisir', defBtn && (await pop.clickText('Varsayılan Yap')) === true);
  await sleep(1000);
  await pop.done();
  let filledSolo = '';
  for (let i = 0; i < 4 && filledSolo !== 'D-PAROLA-SOLO-3'; i++) { // pencere odagi kararsizligi: one getir ve yeniden dene
    await p.bringToFront();
    await p.reload();
    await sleep(2800);
    filledSolo = await p.evaluate(() => document.querySelector('input[type="password"]').value);
  }
  check('popup_guven_sonrasi_sayfa_dolduruldu', filledSolo === 'D-PAROLA-SOLO-3', filledSolo);
  await p.close();

  // ---------- popup: oto-doldurma kapali kayit ----------
  p = await open('https://veto.innova.com.tr/login');
  ({ pop, status } = await popupOn(p));
  txt = await pop.text();
  check('popup_kayitta_otomatik_doldurma_kapali_notu', /otomatik doldurma kapalı/.test(txt), txt);
  await pop.done();
  await p.close();

  // ---------- popup: kayitsiz site, IDN, karisik yazi, izinsiz site, desteklenmeyen sayfa ----------
  p = await open('https://yok.innova.com.tr/login');
  ({ pop, status } = await popupOn(p));
  check('popup_kayitli_hesap_yok', /kayıtlı hesap yok/.test(status), status);
  await pop.done();
  await p.close();

  p = await open('https://xn--tst-qla.innova.com.tr/login');
  ({ pop, status } = await popupOn(p));
  txt = await pop.text();
  check('A063_popup_IDN_unicode_ve_ascii_birlikte', /Uluslararası alan adı/.test(txt) && txt.includes('xn--tst-qla'), txt.slice(0, 300));
  await pop.done();
  await p.close();

  p = await open('https://xn--pple-43d.innova.com.tr/login');
  ({ pop, status } = await popupOn(p));
  txt = await pop.text();
  check('A063_popup_karisik_yazi_uyarisi', /karışık yazı sistemi/.test(txt), txt.slice(0, 300));
  await pop.done();
  await p.close();

  p = await open('https://evil.example.org/login');
  ({ pop, status } = await popupOn(p));
  txt = await pop.text();
  // Izinsiz sitede tarayici sekme adresini eklentiye vermez (tab.url gizli): popup, kullanicidan simgeye bu sayfada tiklamasini ister
  // (gercek simge tiklamasi activeTab verir; chrome.action.openPopup bunu vermez). Bu, izinsiz sitenin adresinin gozlenmedigini gosterir.
  check('A071_popup_izinsiz_sitede_adres_gozlenmez_aciklama_gosterir', /Bu sayfaya erişim yok/.test(txt) && txt.includes('Gerçek hedef: —') && !txt.includes('evil.example.org'), txt.slice(0, 300));
  await pop.done();
  await p.close();

  const blank = await b.ctx.newPage();
  await blank.goto('about:blank');
  await blank.bringToFront();
  await sleep(300);
  const sw = await b.sw();
  void sw;
  ({ pop, status } = await popupOn(blank));
  txt = await pop.text();
  check('popup_desteklenmeyen_sayfa_nedeni', /desteklenm|erişim yok|HTTPS değil/.test(txt), txt.slice(0, 300));
  await pop.done();
  await blank.close();

  // ---------- popup: gonderim sonrasi kaydetme onerisi paneli (W07 gercek popup) ----------
  p = await open('https://solo.innova.com.tr/login');
  await submitCapture(p, 'yeni-kullanici', 'D-YENI-PAROLA-5');
  ({ pop, status } = await popupOn(p));
  ({ pop, status } = await popReady(pop, p, 'a097-1'));
  txt = await pop.text();
  check('A097_popup_aday_karti_kaynak_origin_parola_gizli', /Bu hesap bilgisini kaydet/.test(txt) && txt.includes('https://solo.innova.com.tr') && txt.includes('Parola: gizli') && !txt.includes('D-YENI-PAROLA-5'), txt.slice(0, 400));
  check('A103_popup_basari_iddiasi_yok_uyari_var', /gerçekten giriş yapılıp yapılmadığını bilmiyoruz/.test(txt), txt);
  const noSel = await pop.eval("(() => { document.querySelectorAll('input[type=radio]').forEach((r) => (r.checked = false)); return true; })()");
  void noSel;
  await pop.clickText('Kaydet');
  await sleep(600);
  check('popup_secenek_secilmeden_kaydet_uyarir', /Önce bir seçenek belirleyin/.test(await pop.text()), await pop.text());
  const vazgecti = await pop.clickText('Vazgeç');
  // dismiss -> re-render yavas SW'de gecikir: panelin bos metnine dönusunu SINIRLI surede BEKLE
  // (assertion degismez; aday store'da henuz silinmemisse kontrol FAIL kalir)
  let a106 = false;
  for (let i = 0; i < 24 && !a106; i++) {
    a106 = vazgecti === true && /Bekleyen kayıt önerisi yok/.test(await pop.text());
    if (!a106) await sleep(250);
  }
  check('A106_popup_vazgec_adayi_siler', a106);
  await pop.done();
  // tekrar yakala ve onayla (CREATE)
  await submitCapture(p, 'yeni-kullanici', 'D-YENI-PAROLA-5');
  ({ pop, status } = await popupOn(p));
  ({ pop, status } = await popReady(pop, p, 'a097-2'));
  await pop.eval("(() => { const r = [...document.querySelectorAll('input[type=radio]')].find((x) => x.value === 'NEW'); if (r) r.checked = true; return !!r; })()");
  await pop.clickText('Kaydet');
  // Onay -> kasa yazimi asenkron; kapsam derlemesi (CDP profiler) SW'yi yavaslatir: sonucu SABIT uyku yerine
  // sonuc-bazli sinirli poll ile bekle (assertion gevsetilmez; yalniz asenkron islem tamamlanir)
  let afterCreate = [];
  for (let i = 0; i < 20; i++) {
    afterCreate = (await b.msg('UI_ENTRY_LIST')).entries ?? [];
    if (afterCreate.some((e) => e.username === 'yeni-kullanici')) break;
    await sleep(500);
  }
  check('A097_popup_onayla_kayit_olustu', afterCreate.some((e) => e.username === 'yeni-kullanici'), afterCreate.map((e) => e.username));
  await pop.done();
  // mevcut hesap icin degisen parola (UPDATE)
  await p.reload();
  await sleep(2500);
  await submitCapture(p, 'solo', 'D-DEGISEN-PAROLA-6');
  ({ pop, status } = await popupOn(p));
  ({ pop, status } = await popReady(pop, p, 'a098'));
  txt = await pop.text();
  check('A098_popup_guncelleme_karti', /parolasını güncelle/.test(txt), txt.slice(0, 300));
  await pop.clickText('Parolayı Güncelle');
  // Onay -> kasa yazimi asenkron; sonucu sabit uyku degil sonuc-bazli sinirli poll ile bekle
  const soloId = (await b.msg('UI_ENTRY_LIST')).entries.find((e) => e.title === 'Solo').id;
  let rv = await b.msg('UI_ENTRY_REVEAL', { id: soloId });
  for (let i = 0; i < 20 && !(rv.ok && rv.password === 'D-DEGISEN-PAROLA-6'); i++) {
    await sleep(500);
    rv = await b.msg('UI_ENTRY_REVEAL', { id: soloId });
  }
  check('A098_popup_guncelleme_uygulandi', rv.ok && rv.password === 'D-DEGISEN-PAROLA-6', rv.code);
  await pop.done();

  // ---------- popup: yabanci form action nedeni ----------
  let lastFill = null;
  for (let i = 0; i < 4 && lastFill !== 'FOREIGN_ACTION'; i++) {
    await p.bringToFront();
    await p.goto('https://solo.innova.com.tr/foreign');
    await sleep(2800);
    const tid = await (await b.sw()).evaluate(async () => (await chrome.tabs.query({})).find((t) => (t.url ?? '').endsWith('/foreign'))?.id ?? null);
    lastFill = (await b.msg('UI_SITE_INFO', { tabId: tid })).lastFill ?? null;
  }
  check('A120_yabanci_form_action_nedeni_core_tarafindan_kaydedilir', lastFill === 'FOREIGN_ACTION', lastFill);
  ({ pop, status } = await popupOn(p));
  txt = await pop.text();
  check('A120_popup_hedef_ve_izin_durumunu_gosterir_reddi_varsa_nedenini', /Tarayıcı izni: var/.test(txt), txt.slice(0, 400));
  await pop.done();
  await p.close();

  // ---------- popup: kilitli ----------
  await b.msg('UI_LOCK');
  p = await open('https://solo.innova.com.tr/login');
  ({ pop, status } = await popupOn(p));
  txt = await pop.text();
  check('popup_kilitliyken_kilit_mesaji', /Kasa kilitli/.test(txt), txt.slice(0, 300));
  await pop.click('#ac');
  await sleep(1200);
  check('popup_kasayi_ac_dugmesi_vault_sayfasi_acar', b.ctx.pages().some((x) => x.url().endsWith('/vault.html')), b.ctx.pages().map((x) => x.url()));
  await pop.done();
  await p.close();
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1200);
} finally {
  await b?.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
void unlockUi; void vaultPage; void waitVault;
