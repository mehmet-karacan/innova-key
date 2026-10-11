// W05 gercek tarayici dogrulamasi (tam UI akislari). Calistirma: node tests/e2e/w05-spike.mjs [chrome|msedge]
// Yalniz sentetik veri; gercek parola yok. Ekran goruntuleri artifacts/evidence/screens/ altina kaydedilir (sentetik).
import { chromium } from '@playwright/test';
import { stubOsIdle } from './idle-stub.mjs';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const channel = process.argv[2] ?? 'chrome';
const tag = channel === 'chrome' ? 'chrome' : 'edge';
const MASTER = 'Sentetik W05 Ana Parola 2026!';
const XSS = '<img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
const shots = resolve('artifacts/evidence/screens');
mkdirSync(shots, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'innova-w05-'));
const ext = join(profile, 'ext');
cpSync(resolve(process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'), ext, { recursive: true });
await stubOsIdle(ext); // bkz. idle-stub.mjs

const R = { checks: {}, info: {}, consoleErrors: [] };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ctx, id, page;
let msgLog;

try {
  ctx = await chromium.launchPersistentContext(profile, {
    channel, headless: false, viewport: { width: 1100, height: 800 },
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  const cdp = await ctx.browser().newBrowserCDPSession();
  ({ id } = await cdp.send('Extensions.loadUnpacked', { path: ext }));
  R.info.browserVersion = ctx.browser().version();
  // Kurulum olaylari (onInstalled -> STARTUP kilidi) tamamlansin; gercek kullanimda bu kurulum aninda olur
  if (!ctx.serviceWorkers().some((w) => w.url().includes(id))) await ctx.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => undefined);
  await sleep(1500);

  page = await ctx.newPage();
  msgLog = [];
  await page.exposeFunction('__log', (x) => msgLog.push(`${new Date().toISOString().slice(14, 23)} ${x}`));
  await page.addInitScript(() => {
    const orig = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = async (m) => { const r = await orig(m); window.__log(`${m.type} -> ${String(r?.ok)} ${r?.code ?? r?.state ?? ''}`); return r; };
    chrome.runtime.onMessage.addListener((m) => window.__log(`EVENT ${m?.type} ${JSON.stringify(m?.payload)}`));
  });
  page.on('console', (m) => { if (m.type() === 'error') R.consoleErrors.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => R.consoleErrors.push(String(e).slice(0, 200)));
  page.on('dialog', (d) => { R.info.unexpectedDialog = d.message(); void d.dismiss(); }); // alert() calisirsa yakalanir
  const open = async () => { await page.goto(`chrome-extension://${id}/vault.html`); await page.locator('#view').waitFor(); };
  const rpc = (type, payload) => page.evaluate(([t, p]) => chrome.runtime.sendMessage({ protocolVersion: 1, requestId: crypto.randomUUID(), type: t, ...(p ? { payload: p } : {}) }), [type, payload]);
  const shot = async (n) => page.screenshot({ path: join(shots, `${tag}-${n}.png`), fullPage: true });
  const text = async () => (await page.locator('body').innerText());

  await open();
  // ---------- Kurulum (A109) ----------
  await page.getByRole('heading', { name: 'İnnova Anahtar’a Hoş Geldiniz' }).waitFor();
  const logo = await page.evaluate(() => { const i = [...document.querySelectorAll('img.logo')].find((x) => x.getBoundingClientRect().width > 0); return i && { w: i.getBoundingClientRect().width, h: i.getBoundingClientRect().height, nw: i.naturalWidth, nh: i.naturalHeight, src: i.getAttribute('src'), alt: i.alt }; });
  R.info.logo = logo;
  check('logo_yerel_ve_oran_korunur', logo && /^assets\/innova-logo(-beyaz)?\.svg$/.test(logo.src) && logo.h >= 25 && Math.abs(logo.w / logo.h - 825.84 / 157.13) < 0.05, logo);
  check('logo_alt_metni', logo?.alt === 'İnnova', logo);
  check('kurtarma_siniri_gorunur', /kurtarma yolu yok|kurtaramaz/.test(await text()));
  await shot('01-kurulum');

  await page.getByRole('button', { name: 'Kasayı Oluştur' }).click();
  check('bos_kurulum_hata_ve_odak', (await page.locator('[aria-invalid="true"]').count()) >= 1 && (await page.evaluate(() => document.activeElement?.getAttribute('aria-invalid'))) === 'true');
  const m1 = page.getByLabel('Ana Parola', { exact: true });
  const m2 = page.getByLabel('Ana Parolayı Tekrar Girin');
  await m1.fill('kisa parola 14c'.slice(0, 14));
  await m2.fill('kisa parola 14c'.slice(0, 14));
  await page.getByRole('button', { name: 'Kasayı Oluştur' }).click();
  check('kisa_master_reddedilir', /en az 15 karakter/.test(await page.locator('.error').first().innerText()));
  const describedBy = await m1.getAttribute('aria-describedby');
  check('hata_iliskisi_aria_describedby', !!describedBy && (await page.locator(`#${describedBy.split(' ').pop()}`).innerText()).length > 0, describedBy);
  await m1.fill(MASTER);
  await m2.fill(MASTER + 'x');
  await page.getByRole('button', { name: 'Kasayı Oluştur' }).click();
  check('tekrar_uyusmazligi_ve_onay_zorunlu', /aynı değil/.test(await text()) && /onaylamanız gerekir/.test(await text()));
  await m2.fill(MASTER);
  await page.getByLabel(/Ana parolamı unutursam/).check();
  await page.getByLabel('Parolaları göster').check();
  check('goster_isaret_kutusu_alan_tipini_degistirir', (await m1.getAttribute('type')) === 'text');
  await page.getByLabel('Parolaları göster').uncheck();
  await page.getByRole('button', { name: 'Kasayı Oluştur' }).click();
  await page.getByRole('button', { name: 'Kilitle' }).waitFor({ timeout: 30000 });
  check('kurulum_tamam_kasa_acik', true);
  check('kurulum_bilgi_notu_yedek_dürüst', /Yedek ve Taşıma/.test(await text()) && /yalnızca bu cihazdadır/.test(await text()));
  check('kurulum_sonrasi_ana_parola_alanda_kalmaz', !(await page.content()).includes(MASTER));

  // ---------- Bos durum ----------
  // 'Kilitle' butonu kabuk cizilir cizilmez gorunur; liste henuz yukleniyor olabilir. Assert'ten once
  // listenin GERCEKTEN cizilmesini (ilk li: bos durum ya da ilk kayit) bekle — race kapatilir, bekletme uydurmasi yok.
  await page.locator('#entry-list li').first().waitFor({ timeout: 15000 });
  check('bos_durum_metni', /Henüz kayıt yok/.test(await text()));
  await shot('02-bos-kasa');

  // ---------- Kayit ekleme: uretici + XSS yukleri (A110/A112/A115) ----------
  await page.getByRole('button', { name: 'Yeni Kayıt' }).click();
  await page.getByLabel('Başlık', { exact: true }).fill(`Jira ${XSS}`);
  await page.getByLabel('Kullanıcı Adı', { exact: true }).fill(`kullanici ${XSS}`);
  await page.getByRole('button', { name: 'Yeni Parola Üret' }).click();
  const gen = await page.getByLabel(/Üretilen parola/).inputValue();
  check('uretici_24_karakter_ve_kume_sartlari', gen.length === 24 && /[a-z]/.test(gen) && /[A-Z]/.test(gen) && /[0-9]/.test(gen) && /[^a-zA-Z0-9]/.test(gen), gen.length);
  check('uretici_parolayi_kendiliginden_degistirmez', (await page.getByLabel('Parola', { exact: true }).inputValue()) === '');
  await page.getByRole('button', { name: 'Bu Parolayı Kullan' }).click();
  const pwField = await page.getByLabel('Parola', { exact: true }).inputValue();
  check('uretici_degeri_acik_eylemle_yerlesir', pwField === gen);
  check('uretilen_deger_canli_bolgede_yok', !(await page.locator('#status-region, #alert-region').allInnerTexts()).join(' ').includes(gen));
  await page.getByPlaceholder('https://uygulama.ornek.com.tr/giris').first().fill('jira.ornek.com/giris?x=1');
  await page.getByLabel('Etiketler').fill('iş, ortak');
  await page.getByLabel('Notlar').fill(`not ${XSS}`);
  await shot('03-kayit-formu');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await page.locator('#entry-list button.item').first().waitFor();
  check('kayit_eklendi_listede', (await page.locator('#entry-list button.item').count()) === 1);
  await page.locator('#entry-list button.item').first().click();
  await page.locator('#detail-title').waitFor();
  const xss = await page.evaluate(() => ({ x: window.__xss, imgs: document.querySelectorAll('#detail img, #entry-list img').length, scripts: document.querySelectorAll('#view script').length, titleText: document.querySelector('#detail-title')?.textContent }));
  check('A115_html_calismaz_duz_metin_gorunur', xss.x === undefined && xss.imgs === 0 && xss.scripts === 0 && xss.titleText.includes('<img src=x'), xss);
  check('A115_alert_cagrilmadi', R.info.unexpectedDialog === undefined, R.info.unexpectedDialog);
  const detailText = await page.locator('#detail').innerText();
  check('detay_parola_maskeli', !detailText.includes(gen) && detailText.includes('Parola'));
  check('kapsam_adresten_uretildi_query_atildi', /Site: https:\/\/jira\.ornek\.com(?!\/giris)/.test(detailText), detailText.slice(0, 300));
  await shot('04-detay');

  // ---------- Goster / Kopyala (A113/A114/A116) ----------
  await page.getByRole('button', { name: 'Göster' }).click();
  await page.getByRole('button', { name: 'Gizle' }).waitFor();
  check('goster_parolayi_gorunur_kilar', (await page.getByLabel('Parola (görünür)').inputValue()) === gen);
  check('A117_goster_sonrasi_odak_dugmede_kalir', (await page.evaluate(() => document.activeElement?.id)) === 'btn-reveal', await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
  check('goster_canli_bolgede_parola_yok', !(await page.locator('#status-region, #alert-region').allInnerTexts()).join(' ').includes(gen));
  await page.getByRole('button', { name: 'Gizle' }).click();
  await page.getByRole('button', { name: 'Göster' }).waitFor();
  check('gizle_parolayi_maskeler', (await page.getByLabel('Parola (gizli)').inputValue()).startsWith('•'));
  const copyBtn = page.getByRole('button', { name: 'Kopyala' });
  check('kopyala_politika_kapaliyken_devre_disi_ve_nedeni_var', (await copyBtn.getAttribute('aria-disabled')) === 'true' && /politika.*kopyalamaya izin vermiyor/.test(await text()));
  const entryId = (await rpc('UI_ENTRY_LIST')).entries[0].id;
  const rpcCopy = await rpc('UI_ENTRY_COPY', { id: entryId });
  check('A113_UI_disi_RPC_kopyalama_politika_kapaliyken_reddedilir', rpcCopy.ok === false && rpcCopy.code === 'POLICY_BLOCKED', rpcCopy);
  const rpcListPw = JSON.stringify(await rpc('UI_ENTRY_LIST'));
  check('liste_RPC_parola_icermez', !rpcListPw.includes(gen));

  // ---------- Duzenleme: parola korunur (A110) ----------
  await page.getByRole('button', { name: 'Düzenle' }).click();
  check('duzenle_parola_alani_yok_degistir_dugmesi_var', (await page.getByRole('button', { name: 'Parolayı Değiştir' }).count()) === 1 && (await page.getByLabel('Yeni Parola').count()) === 0);
  await page.getByLabel('Başlık', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  check('duzenle_bos_baslik_hata_ve_odak', (await page.evaluate(() => document.activeElement?.getAttribute('aria-invalid'))) === 'true');
  await page.getByLabel('Başlık', { exact: true }).fill('Jira (düzenlendi)');
  await page.getByRole('button', { name: 'Kaydet' }).click();
  await page.locator('#detail-title').waitFor();
  await page.getByRole('button', { name: 'Göster' }).click();
  check('duzenleme_parolayi_silmedi', (await page.getByLabel('Parola (görünür)').inputValue()) === gen);
  await page.getByRole('button', { name: 'Gizle' }).click();

  // ---------- Arama / etiket ----------
  await page.getByLabel('Ara', { exact: true }).fill('yok-boyle-bir-sey');
  check('arama_eslesme_yok_mesaji', /eşleşen kayıt yok/.test(await text()));
  await page.getByLabel('Ara', { exact: true }).fill('düzenlendi');
  check('arama_baslik_eslesir', (await page.locator('#entry-list button.item').count()) === 1);
  await page.getByLabel('Ara', { exact: true }).fill('');
  await page.getByRole('button', { name: 'ortak', exact: true }).click();
  await page.locator('#entry-list button.item').first().waitFor();
  check('etiket_suzgeci', (await page.locator('#entry-list button.item').count()) === 1 && (await page.getByRole('button', { name: 'ortak', exact: true }).getAttribute('aria-pressed')) === 'true');
  check('A117_etiket_sonrasi_odak_dugmede_kalir', (await page.evaluate(() => document.activeElement?.id.startsWith('chip-'))) === true);
  await page.getByRole('button', { name: 'ortak', exact: true }).click();

  // ---------- Silme dialogu: odak, Escape, Enter (A117) ----------
  const delBtn = page.getByRole('button', { name: 'Sil', exact: true });
  await delBtn.focus();
  await delBtn.click();
  const dlg = page.getByRole('dialog');
  await dlg.waitFor();
  check('A117_dialog_ilk_odak_vazgec', (await page.evaluate(() => document.activeElement?.textContent)) === 'Vazgeç');
  await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab');
  check('A117_dialog_odak_tuzagi', await page.evaluate(() => !!document.activeElement?.closest('dialog')));
  await page.keyboard.press('Escape');
  await dlg.waitFor({ state: 'detached' });
  check('A117_escape_kapatir_kayit_silinmez', (await page.locator('#entry-list button.item').count()) === 1);
  check('A117_odak_sil_dugmesine_doner', (await page.evaluate(() => document.activeElement?.textContent)) === 'Sil');
  await delBtn.click();
  await dlg.waitFor();
  await page.keyboard.press('Enter'); // varsayilan odak Vazgec: yikici eylem tetiklenmez
  await dlg.waitFor({ state: 'detached' });
  check('A117_enter_yikici_eylemi_tetiklemez', (await page.locator('#entry-list button.item').count()) === 1);
  await delBtn.click();
  await dlg.waitFor();
  check('silme_gecmis_kalicilik_uyarisi', /önceki anlık görüntüde/.test(await dlg.innerText()));
  await shot('05-silme-dialogu');
  await page.getByRole('button', { name: 'Vazgeç' }).click();

  // ---------- Odak gorunurlugu (A117/A119) ----------
  await page.getByRole('button', { name: 'Yeni Kayıt' }).focus();
  const fo = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { style: s.outlineStyle, width: parseFloat(s.outlineWidth) }; });
  check('odak_gostergesi_gorunur', fo.style !== 'none' && fo.width >= 2, fo);

  // ---------- Ayarlar (A116) ----------
  await page.getByRole('button', { name: 'Güvenlik ve Ayarlar' }).click();
  await page.getByRole('heading', { name: 'Güvenilen Siteler' }).waitFor();
  check('ayarlar_politika_yok_aciklamasi', /yönetilen bir kurum politikası yok/.test(await text()));
  check('ayarlar_guvenilen_site_bos', /Henüz otomatik doldurmaya güvenilen bir site yok/.test(await text()));
  await page.getByLabel('Boşta Kilit Süresi').selectOption('60');
  await page.getByRole('button', { name: 'Süreleri Kaydet' }).click();
  await sleep(500);
  const effAfter = await rpc('UI_SETTINGS_GET');
  check('ayarlar_sure_kisaltma_kaydedildi', effAfter.effective.idleSeconds === 60, effAfter);
  const longer = await rpc('UI_SETTINGS_SET', { idleSeconds: 9999 });
  // chrome.idle gercek OS girdisini olcer (otomasyon girdisi sayilmaz): uzun beklemelerde yanlis kilit olmasin diye varsayilana don
  await page.getByLabel('Boşta Kilit Süresi').selectOption('300');
  await page.getByRole('button', { name: 'Süreleri Kaydet' }).click();
  await sleep(500);
  check('ayarlar_sure_varsayilana_donuldu', (await rpc('UI_SETTINGS_GET')).effective.idleSeconds === 300);
  check('ayarlar_sure_uzatma_reddedilir', longer.ok === false);
  await page.getByLabel(/Güvenilen sitelerde parolayı kendiliğinden doldur/).uncheck();
  await sleep(400);
  check('ayarlar_otomatik_doldurma_kapandi', (await rpc('UI_SETTINGS_GET')).autoFillEnabled === false);
  await page.getByLabel(/Güvenilen sitelerde parolayı kendiliğinden doldur/).check();
  await shot('06-ayarlar');

  // ---------- Hakkinda ----------
  await page.getByRole('button', { name: 'Hakkında' }).click();
  const about = await text();
  check('hakkinda_kurum_surum_gizlilik', about.includes('İnnova Bilişim Çözümleri A.Ş.') && /Sürüm\s*0\.0\.1/.test(about) && /ağ bağlantısı kullanmaz/.test(about));
  check('hakkinda_sertifika_iddiasi_yok', /sertifikasına veya denetimine sahip değildir/.test(about) && !/askeri|kırılamaz/i.test(about));
  await page.getByRole('button', { name: 'Destek Bilgisini Göster' }).click();
  await page.waitForFunction(() => (document.querySelector('textarea')?.value ?? '').length > 0);
  const diag = await page.getByLabel('Destek bilgisi').inputValue();
  check('teshis_redakte', !diag.includes(gen) && !diag.includes('Jira') && !diag.includes(MASTER) && diag.includes('surum'), diag);
  await shot('07-hakkinda');

  // ---------- Uretici sekmesi ----------
  await page.getByRole('button', { name: 'Üretici' }).click();
  check('uretici_sekmesi_kopyalama_politika_aciklamasi', /politikası panoya kopyalamaya izin vermiyor/.test(await text()));

  // ---------- Kilitleme: UI temizlenir (A028) ----------
  await page.getByRole('button', { name: 'Kasa', exact: true }).click();
  await page.getByRole('button', { name: 'Kilitle' }).click();
  await page.getByRole('heading', { name: 'Kasa Kilitli' }).waitFor();
  const afterLock = await page.evaluate(() => document.body.innerText + document.documentElement.innerHTML);
  check('A028_kilit_sonrasi_dom_kayit_icermez', !afterLock.includes('Jira') && !afterLock.includes(gen) && !afterLock.includes('düzenlendi'));
  const lockedList = await rpc('UI_ENTRY_LIST');
  check('kilitliyken_RPC_reddedilir', lockedList.ok === false && lockedList.code === 'LOCKED', lockedList);
  await shot('08-kilitli');

  // ---------- Kilit acma: Caps Lock, yanlis parola, iptal, dogru parola ----------
  const up = page.getByLabel('Ana Parola', { exact: true });
  await up.focus();
  await page.keyboard.down('CapsLock'); await page.keyboard.up('CapsLock');
  await up.fill('yanlis ana parola numarasi 1');
  await page.getByRole('button', { name: 'Kilidi Aç' }).click();
  await page.getByText('Ana parola yanlış veya dosya bozuk.').waitFor();
  check('yanlis_parola_belirsiz_hata_mesaji', true);
  check('yanlis_parola_alert_rolu', (await page.locator('.error[role="alert"]').count()) >= 1);
  await up.fill(MASTER);
  await page.getByRole('button', { name: 'İptal' }).click();
  check('iptal_alani_temizler', (await up.inputValue()) === '');
  await up.fill(MASTER);
  await page.getByRole('button', { name: 'Kilidi Aç' }).click();
  await page.getByRole('button', { name: 'Kilitle' }).waitFor({ timeout: 30000 });
  await page.waitForFunction(() => document.querySelectorAll('#entry-list button.item').length >= 1, null, { timeout: 8000 }).catch(() => undefined); // liste cizimi asenkron
  check('dogru_parola_kasayi_acar', (await page.locator('#entry-list button.item').count()) === 1);
  check('acilista_ana_parola_dom_da_yok', !(await page.content()).includes(MASTER));

  // ---------- Taze dogrulama (A055): 120 sn sonra core reddeder, UI ana parola ister ----------
  const stNow = await rpc('UI_VAULT_STATE');
  const epoch = stNow.epochId;
  const freshStart = Date.now();
  const preReveal = await rpc('UI_ENTRY_REVEAL', { id: entryId });
  check('A055_taze_pencerede_reveal_calisir', preReveal.ok === true, preReveal.code);
  // Kullanici etkin: UI dokunuslari bosta suresini yeniler ama taze dogrulamayi yenilemez
  while (Date.now() - freshStart < 124_000) {
    await sleep(20_000);
    const t = await rpc('UI_TOUCH', { epochId: epoch });
    if (!t.ok) { check('A055_oturum_etkinken_acik_kaldi', false, t); break; }
  }
  const staleReveal = await rpc('UI_ENTRY_REVEAL', { id: entryId });
  check('A055_UI_disi_RPC_reveal_taze_auth_ister', staleReveal.ok === false && staleReveal.code === 'FRESH_AUTH_REQUIRED', staleReveal);
  check('A055_hassas_olmayan_islem_calisir', (await rpc('UI_ENTRY_LIST')).ok === true);
  await page.getByRole('button', { name: 'Kasa', exact: true }).click();
  await page.locator('#entry-list button.item').first().click();
  await page.locator('#detail-title').waitFor();
  await page.getByRole('button', { name: 'Göster' }).click();
  const rdlg = page.getByRole('dialog', { name: 'Ana Parolanızı Yeniden Girin' });
  await rdlg.waitFor();
  check('A055_UI_ana_parola_ister', true);
  await rdlg.getByLabel('Ana Parola').fill('yanlis ana parola numarasi 7');
  await rdlg.getByRole('button', { name: 'Doğrula' }).click();
  await rdlg.getByText('Ana parola yanlış veya dosya bozuk.').waitFor();
  check('A055_yanlis_parola_dialogu_acik_birakir', await rdlg.isVisible());
  await rdlg.getByLabel('Ana Parola').fill(MASTER);
  await rdlg.getByRole('button', { name: 'Doğrula' }).click();
  await rdlg.waitFor({ state: 'detached' });
  await page.getByRole('button', { name: 'Gizle' }).waitFor();
  check('A055_dogru_parola_sonrasi_parola_gorunur', (await page.getByLabel('Parola (görünür)').inputValue()) === gen);
  check('A055_odak_dialogdan_donunce_dugmeye_doner', (await page.evaluate(() => document.activeElement?.id)) === 'btn-reveal', await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80)));
  await page.getByRole('button', { name: 'Gizle' }).click();

  // ---------- Zoom / kucuk genislik (A119) ----------
  for (const [w, h2, name] of [[640, 800, 'zoom200'], [320, 568, 'telefon']]) {
    await page.setViewportSize({ width: w, height: h2 });
    await sleep(250);
    const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    check(`A119_${name}_yatay_tasma_yok`, ov.sw <= ov.cw + 1, ov);
    await shot(`09-${name}`);
  }
  await page.setViewportSize({ width: 1100, height: 800 });

  // ---------- Popup kucuk boyut ----------
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 340, height: 480 });
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await popup.waitForTimeout(800);
  const pov = await popup.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h1: document.querySelector('h1')?.textContent }));
  check('A119_popup_340px_tasma_yok', pov.sw <= pov.cw + 1, pov);
  const plogo = await popup.evaluate(() => { const i = [...document.querySelectorAll('img.logo')].find((x) => x.getBoundingClientRect().width > 0); return i && i.getBoundingClientRect().height; });
  check('popup_logo_min_25px', plogo >= 25, plogo);
  await popup.screenshot({ path: join(shots, `${tag}-10-popup.png`) });
  await popup.close();

  check('konsol_hatasi_yok', R.consoleErrors.length === 0, R.consoleErrors.slice(0, 3));
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 900);
  R.info.msgLogTail = (typeof msgLog !== 'undefined' ? msgLog : []).slice(-25);
  try { await page?.screenshot({ path: join(shots, `${tag}-HATA.png`) }); } catch { /* yok */ }
} finally {
  await ctx?.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
