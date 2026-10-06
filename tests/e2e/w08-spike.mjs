// W08 gercek tarayici dogrulamasi: yedek, iki ayri temiz profil arasinda tasima, rekey, kurtarma, sifirlama.
// Calistirma: node tests/e2e/w08-spike.mjs [chrome|msedge]. Gercek siteye istek yok; yalniz sentetik veri.
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { stubOsIdle } from './idle-stub.mjs';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'Sentetik W08 Tarayici Ana Parola 2026';
const FILE_MASTER = 'Sentetik W08 Yedek Dosya Parolasi 2027';
const NEW_MASTER = 'Sentetik W08 Yeni Ana Parola 2028!';
const APP = 'https://app.innova.com.tr';
const P1 = 'W08-PAROLA-KURUMSAL-11';
const P2 = 'W08-PAROLA-MAGAZA-22';

const root = mkdtempSync(join(tmpdir(), 'innova-w08-'));
const mkExt = async (name) => {
  const ext = join(root, name, 'ext');
  cpSync(resolve(process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'), ext, { recursive: true });
  await stubOsIdle(ext);
  await build({ entryPoints: { probe8: 'tests/e2e/w08-probe.ts' }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120', platform: 'browser', logLevel: 'silent' });
  writeFileSync(join(ext, 'probe8.html'), '<!doctype html><meta charset="utf-8"><title>probe8</title><script type="module" src="probe8.js"></script>');
  return ext;
};

const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch(name) {
  const ext = await mkExt(name);
  const ctx = await chromium.launchPersistentContext(join(root, name, 'profile'), {
    channel, headless: false, viewport: { width: 1100, height: 900 }, acceptDownloads: true,
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  const cdp = await ctx.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: ext });
  if (!ctx.serviceWorkers().some((w) => w.url().includes(id))) await ctx.waitForEvent('serviceworker', { timeout: 15000 }).catch(() => undefined);
  await sleep(1500);
  await ctx.route(`${APP}/**`, (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><meta charset="utf-8"><title>App</title><form onsubmit="return false"><input name="username" autocomplete="username"><input type="password" name="password" autocomplete="current-password"><button type="submit">Giriş</button></form>' }));
  const probe = await ctx.newPage();
  await probe.goto(`chrome-extension://${id}/probe8.html`);
  await probe.waitForFunction(() => document.body.dataset.ready === '1');
  const call = (fn, ...a) => probe.evaluate(([f, args]) => globalThis.__w08[f](...args), [fn, a]);
  const msg = (type, payload) => call('send', type, payload);
  const sw = async () => ctx.serviceWorkers().find((w) => w.url().includes(id)) ?? (await ctx.waitForEvent('serviceworker', { timeout: 15000 }));
  return { ctx, id, probe, call, msg, sw };
}

const vaultPage = async (b) => { const v = await b.ctx.newPage(); await v.goto(`chrome-extension://${b.id}/vault.html`); return v; };
const dlg = (v) => v.locator('dialog[open]');
const unlockUi = async (v, master) => {
  await v.locator('#view input[type="password"]').first().fill(master);
  await v.getByRole('button', { name: 'Kilidi aç' }).click();
};
const waitVault = async (v) => v.locator('#lock-btn:not([hidden])').waitFor({ timeout: 25000 });
const openSettings = async (v) => { await v.locator('#nav button[data-tab="settings"]').click(); await v.locator('#backup-card').waitFor({ timeout: 10000 }); };
const dlgError = async (v) => (await v.locator('dialog[open] .error[role="alert"]:not([hidden])').first().textContent({ timeout: 25000 }).catch(() => null));
const noticeText = async (v) => (await v.locator('#view .notice').first().textContent({ timeout: 25000 }).catch(() => ''));
const entryCount = async (b) => { const r = await b.msg('UI_ENTRY_LIST'); return r.ok ? r.entries.length : -1; };

let A, B;
const exportFile = join(root, 'yedek.ivault');
try {
  // =========================================================== PROFIL A
  A = await launch('A');
  R.info.browserVersion = A.ctx.browser().version();
  const seeded = await A.call('seed', MASTER);

  // Cihaz guveni olustur (rekey/sifirlamada davranisi gormek icin): UI uzerinden kilidi ac, sonra guven ver
  let v = await vaultPage(A);
  await unlockUi(v, MASTER);
  await waitVault(v);
  const appPage = await A.ctx.newPage();
  await appPage.goto(`${APP}/login`);
  await sleep(1500);
  const tab = await (await A.sw()).evaluate(async (pre) => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith(pre))?.id ?? null, `${APP}/login`);
  const trust = await A.msg('UI_TRUST_ORIGIN', { tabId: tab, entryId: seeded.e1 });
  check('hazirlik_cihaz_guveni_olustu', trust.ok === true, trust);
  await appPage.close();
  const headerBefore = await A.call('header');

  // ---------- A121: sifreli export (gercek indirme) ----------
  await openSettings(v);
  await v.locator('#btn-export').click();
  await dlg(v).locator('input[type="password"]').nth(0).fill(FILE_MASTER);
  await dlg(v).locator('input[type="password"]').nth(1).fill(FILE_MASTER);
  await dlg(v).getByRole('button', { name: 'Yedeği oluştur' }).click();
  check('A121_onay_kutusu_olmadan_export_baslamaz', (await dlgError(v))?.includes('onaylamanız') === true, await dlgError(v));
  await dlg(v).locator('#exp-ack').check();
  const [dl] = await Promise.all([
    v.waitForEvent('download', { timeout: 60000 }),
    dlg(v).getByRole('button', { name: 'Yedeği oluştur' }).click(),
  ]);
  await dl.saveAs(exportFile);
  const fileBytes = readFileSync(exportFile);
  const fileText = fileBytes.toString('latin1');
  check('A121_indirme_gercekten_olustu', fileBytes.length > 200 && dl.suggestedFilename().endsWith('.ivault'), dl.suggestedFilename());
  let parsed = null;
  try { parsed = JSON.parse(fileBytes.toString('utf8')); } catch { /* */ }
  check('A121_dosya_gecerli_sifreli_kap_alan_kumesi', parsed && Object.keys(parsed).join() === 'protected,wrappedKey,revision,payloadIv,ciphertext', parsed && Object.keys(parsed));
  const header = parsed ? Buffer.from(parsed.protected, 'base64').toString('utf8') : '';
  check('A121_baslikta_ve_dosyada_duz_metin_yok', !['servis-kullanici', 'gizli-magaza', 'GIZLI-NOT-W08', 'Magaza', 'Kurumsal', P1, P2, 'innova.com.tr'].some((n) => fileText.includes(n) || header.includes(n)), 'duz metin');
  await v.locator('dialog[open]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
  const sayText = await v.locator('#backup-card [role="status"]').first().textContent();
  check('A121_kaydetme_iptali_dogru_ifade_edilir', /indirmeyi başlattı/.test(sayText ?? '') && /iptal edilip edilmediğini bildirmez/.test(sayText ?? ''), sayText);

  // ---------- A134/A121: yedegi dogrula (geri acilis kaniti), kasayi degistirmez ----------
  const slotsBeforeVerify = await A.call('slots');
  await v.locator('#btn-verify').click();
  await dlg(v).locator('input[type="file"]').setInputFiles(exportFile);
  await dlg(v).locator('input[type="password"]').fill('Yanlis Sentetik Yedek Parolasi 99');
  await dlg(v).getByRole('button', { name: 'Doğrula' }).click();
  check('A126_yedek_dogrula_yanlis_parola_reddedilir', (await dlgError(v))?.includes('yanlış') === true, await dlgError(v));
  await dlg(v).locator('input[type="password"]').fill(FILE_MASTER);
  await dlg(v).getByRole('button', { name: 'Doğrula' }).click();
  await v.locator('dialog[open]').waitFor({ state: 'detached', timeout: 40000 });
  const vt = await v.locator('#backup-card [role="status"]').first().textContent();
  check('A121_yedek_gercekten_acilir_2_kayit', /doğrulandı: 2 kayıt/.test(vt ?? ''), vt);
  const slotsAfterVerify = await A.call('slots');
  check('A126_dogrulama_kasayi_degistirmez', JSON.stringify(slotsBeforeVerify) === JSON.stringify(slotsAfterVerify), [slotsBeforeVerify, slotsAfterVerify]);

  // ---------- A131/A129: rekey ----------
  await v.locator('#btn-rekey').click();
  await dlg(v).locator('input[type="password"]').nth(0).fill(NEW_MASTER);
  await dlg(v).locator('input[type="password"]').nth(1).fill(NEW_MASTER);
  await dlg(v).locator('#rk-ack').check();
  const dialogText = await dlg(v).textContent();
  check('A132_arayuz_eski_dis_yedek_sinirini_ve_site_parolasi_uyarisini_soyler', /ESKİ ana parolayla açılmaya devam eder/.test(dialogText) && /otomatik yenilenmez|değişmez/.test(dialogText), dialogText.slice(0, 300));
  await dlg(v).getByRole('button', { name: 'Ana parolayı değiştir' }).click();
  await v.locator('#view input[type="password"]').first().waitFor({ timeout: 60000 }); // kilit ekrani
  check('A129_rekey_sonrasi_kilitlenir_ve_bildirim_gosterilir', /Ana parola değiştirildi/.test(await noticeText(v)), await noticeText(v));
  const headerAfter = await A.call('header');
  check('A131_yeni_salt_wrapIv_wrapped_ve_keyEpoch_artti', headerAfter.salt !== headerBefore.salt && headerAfter.wrapIv !== headerBefore.wrapIv && headerAfter.wrapped !== headerBefore.wrapped && headerAfter.keyEpoch === headerBefore.keyEpoch + 1 && headerAfter.vaultId === headerBefore.vaultId, { headerBefore, headerAfter });
  const slotsRekey = await A.call('slots');
  check('A131_onceki_anlik_goruntu_eski_anahtarla_birakilmadi', slotsRekey.slots.previous === undefined, Object.keys(slotsRekey.slots));
  await unlockUi(v, MASTER);
  check('A129_eski_ana_parola_artik_acmaz', (await v.locator('#view .error[role="alert"]:not([hidden])').first().textContent({ timeout: 40000 }).catch(() => ''))?.length > 0);
  await unlockUi(v, NEW_MASTER);
  await waitVault(v);
  check('A129_yeni_ana_parola_acar_kayitlar_ayni', (await entryCount(A)) === 2, await entryCount(A));
  const rv = await A.msg('UI_ENTRY_REVEAL', { id: seeded.e2 });
  check('A129_parola_degeri_korunmus', rv.ok && rv.password === P2, rv.code);
  const tl = await A.msg('UI_TRUST_LIST');
  check('A131_cihaz_guveni_yeni_anahtarla_korundu', tl.ok && tl.deviceStatus === 'OK' && tl.trusts.length === 1, tl);

  // ---------- A134: onceki anlik goruntu kurtarma ----------
  const sv = await A.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: 'Sonradan', username: 'gecici', autoFillEnabled: true, notes: '', tags: [], scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://sonradan.innova.com.tr' }], password: { mode: 'set', value: 'W08-SONRADAN-33' } } });
  check('hazirlik_ucuncu_kayit', sv.ok === true, sv);
  await A.msg('UI_LOCK');
  await A.call('corrupt', 'current');
  const slotsCorrupt = await A.call('slots');
  check('A034_current_bozuk_previous_gecerli_RECOVERY', slotsCorrupt.state === 'RECOVERY_AVAILABLE', slotsCorrupt.state);
  await v.reload();
  await v.getByRole('heading', { name: 'Kasa kurtarma gerekiyor' }).waitFor({ timeout: 15000 });
  check('A034_sessiz_rollback_yok_kurtarma_ekrani', (await A.call('slots')).state === 'RECOVERY_AVAILABLE');
  await v.locator('#view input[type="password"]').first().fill('Yanlis Sentetik Ana Parola 42!!');
  const slotsB4 = await A.call('slots');
  await v.getByRole('button', { name: 'Önceki anlık görüntüden kurtar' }).click();
  check('A034_yanlis_parola_kurtarmaz', (await v.locator('#view .error[role="alert"]:not([hidden])').first().textContent({ timeout: 40000 }).catch(() => ''))?.length > 0);
  check('A034_yanlis_parola_hicbir_sey_yazmaz', JSON.stringify(slotsB4) === JSON.stringify(await A.call('slots')));
  await v.locator('#view input[type="password"]').first().fill(NEW_MASTER);
  await v.getByRole('button', { name: 'Önceki anlık görüntüden kurtar' }).click();
  await v.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 40000 });
  const slotsRec = await A.call('slots');
  check('A034_dogru_parola_kurtarir_bozuk_kopya_ayri_saklanir', slotsRec.state === 'OK' && !!slotsRec.slots.corrupt, slotsRec);
  check('A034_kullaniciya_son_degisiklik_kaybi_soylenir', /son değişiklikleriniz kaybolmuş olabilir/.test(await noticeText(v)), await noticeText(v));
  await unlockUi(v, NEW_MASTER);
  await waitVault(v);
  check('A034_kurtarilan_kasa_acilir_onceki_halde', (await entryCount(A)) === 2, await entryCount(A));

  // ---------- A133: sifirlama iki asamali (sonda; ayri akis) ----------
  await openSettings(v);
  const slotsBeforeReset = await A.call('slots');
  await v.locator('#btn-reset').click();
  await dlg(v).getByRole('button', { name: 'Devam' }).click();
  await v.getByText('Kasayı sıfırla — 2/2').waitFor({ timeout: 10000 });
  check('A133_ilk_asamada_veri_silinmez', JSON.stringify(slotsBeforeReset) === JSON.stringify(await A.call('slots')));
  await dlg(v).locator('input[type="text"]').fill('sil');
  await dlg(v).getByRole('button', { name: 'Kalıcı olarak sil' }).click();
  await sleep(500);
  check('A133_yanlis_ifade_silmez', JSON.stringify(slotsBeforeReset) === JSON.stringify(await A.call('slots')));
  await dlg(v).getByRole('button', { name: 'Vazgeç' }).click();
  check('A133_vazgecince_veri_duruyor', (await A.call('slots')).state === 'OK');
  await v.locator('#btn-reset').click();
  await dlg(v).getByRole('button', { name: 'Devam' }).click();
  await v.getByText('Kasayı sıfırla — 2/2').waitFor({ timeout: 10000 });
  await dlg(v).locator('input[type="text"]').fill('SIL');
  await dlg(v).getByRole('button', { name: 'Kalıcı olarak sil' }).click();
  await v.getByRole('heading', { name: 'İnnova Anahtar’a hoş geldiniz' }).waitFor({ timeout: 20000 });
  const slotsReset = await A.call('slots');
  check('A133_iki_asamali_onay_sonrasi_temizlendi', slotsReset.state === 'EMPTY' && Object.keys(slotsReset.slots).length === 0 && !(await A.call('deviceStateExists')), slotsReset);
  await A.ctx.close();
  A = null;

  // =========================================================== PROFIL B (ikinci, temiz profil)
  B = await launch('B');
  v = await vaultPage(B);
  await v.getByRole('heading', { name: 'İnnova Anahtar’a hoş geldiniz' }).waitFor({ timeout: 15000 });
  const emptySlots = await B.call('slots');
  check('A123_ikinci_profil_gercekten_temiz', emptySlots.state === 'EMPTY', emptySlots);

  // yanlis parola / bozuk dosya: hicbir sey yazilmaz (A126)
  await v.locator('#btn-restore-setup').click();
  await dlg(v).locator('input[type="file"]').setInputFiles(exportFile);
  await dlg(v).locator('input[type="password"]').fill('Yanlis Sentetik Yedek Parolasi 99');
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  check('A126_yanlis_parola_import_reddedilir', (await dlgError(v))?.includes('yanlış') === true, await dlgError(v));
  check('A126_basarisiz_import_kasa_olusturmaz', (await B.call('slots')).state === 'EMPTY');
  const garbage = join(root, 'bozuk.ivault');
  writeFileSync(garbage, '{"degil":"kasa"}');
  await dlg(v).locator('input[type="file"]').setInputFiles(garbage);
  await dlg(v).locator('input[type="password"]').fill(FILE_MASTER);
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  check('A126_bozuk_dosya_reddedilir', (await dlgError(v))?.length > 0 && (await B.call('slots')).state === 'EMPTY', await dlgError(v));
  const tampered = JSON.parse(fileBytes.toString('utf8'));
  const ctBuf = Buffer.from(tampered.ciphertext, 'base64');
  ctBuf[ctBuf.length - 1] ^= 1;
  tampered.ciphertext = ctBuf.toString('base64');
  const tamperedPath = join(root, 'etiket.ivault');
  writeFileSync(tamperedPath, JSON.stringify(tampered));
  await dlg(v).locator('input[type="file"]').setInputFiles(tamperedPath);
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  check('A126_bozuk_etiket_reddedilir_kasa_olusmaz', (await dlgError(v))?.length > 0 && (await B.call('slots')).state === 'EMPTY');

  // basarili tasima
  await dlg(v).locator('input[type="file"]').setInputFiles(exportFile);
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  await v.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 60000 });
  check('A123_temiz_profile_kendi_master_ile_geri_yuklendi', /Yedek geri yüklendi: 2 kayıt/.test(await noticeText(v)), await noticeText(v));
  await unlockUi(v, FILE_MASTER);
  await waitVault(v);
  check('A123_butun_kayitlar_geldi', (await entryCount(B)) === 2, await entryCount(B));
  const r1 = (await B.msg('UI_ENTRY_LIST')).entries;
  const e1b = r1.find((e) => e.title === 'Kurumsal');
  const e2b = r1.find((e) => e.title === 'Magaza');
  const p1 = await B.msg('UI_ENTRY_REVEAL', { id: e1b?.id });
  const p2 = await B.msg('UI_ENTRY_REVEAL', { id: e2b?.id });
  check('A123_parolalar_ve_kapsamlar_dogru', p1.password === P1 && p2.password === P2, [p1.code, p2.code]);
  const g1 = await B.msg('UI_ENTRY_GET', { id: e1b?.id });
  check('A123_notlar_ve_kapsamlar_tasindi', g1.ok && g1.entry.notes === 'GIZLI-NOT-W08' && g1.entry.scopes[0].type === 'CORPORATE_INNOVA', g1.entry?.scopes);
  const hB = await B.call('header');
  check('A123_yeni_vaultId_ve_dosya_DEK_si_tasinmaz', hB.vaultId !== JSON.parse(Buffer.from(parsed.protected, 'base64').toString('utf8')).vaultId && hB.keyEpoch === 1, hB);

  // A124: guven / izin tasinmaz
  const tlB = await B.msg('UI_TRUST_LIST');
  check('A124_cihaz_guveni_tasinmadi', tlB.ok && tlB.trusts.length === 0, tlB);
  const perms = await (await B.sw()).evaluate(async () => (await chrome.permissions.getAll()).origins ?? []);
  check('A124_tarayici_izinleri_tasinmadi', !perms.some((o) => o.includes('gizli-magaza')), perms);
  const ap = await B.ctx.newPage();
  await ap.goto(`${APP}/login`);
  await sleep(3000);
  const filledVals = await ap.evaluate(() => ({ u: document.querySelector('input[name="username"]').value, p: document.querySelector('input[type="password"]').value }));
  check('A124_yeni_profilde_otomatik_doldurma_yeniden_guven_ister', filledVals.u === '' && filledVals.p === '', filledVals);
  await ap.close();

  // A125/A128: mevcut kasanin yerine gecme + tekrar import
  await openSettings(v);
  const slotsPre = await B.call('slots');
  await v.locator('#btn-import').click();
  await dlg(v).locator('input[type="file"]').setInputFiles(exportFile);
  await dlg(v).locator('input[type="password"]').fill(FILE_MASTER);
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  check('A125_mevcut_kasa_varken_acik_onay_olmadan_islem_baslamaz', (await dlgError(v))?.includes('onaylamanız') === true && JSON.stringify(slotsPre) === JSON.stringify(await B.call('slots')), await dlgError(v));
  const ctext = await dlg(v).textContent();
  check('A125_degisim_ve_onceki_goruntu_riski_acikca_yazilir', /DEĞİŞTİRİLECEĞİNİ/.test(ctext) && /önceki anlık görüntü/.test(ctext), ctext.slice(0, 200));
  await dlg(v).locator('#imp-ack').check();
  await dlg(v).locator('input[type="file"]').setInputFiles(garbage);
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  check('A126_degisim_sirasinda_bozuk_dosya_mevcut_kasayi_korur', (await dlgError(v))?.length > 0 && JSON.stringify(slotsPre) === JSON.stringify(await B.call('slots')), await dlgError(v));
  await dlg(v).locator('input[type="file"]').setInputFiles(exportFile);
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  await v.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 60000 });
  const slotsPost = await B.call('slots');
  check('A125_eski_sifreli_kasa_onceki_anlik_goruntude_korunur', !!slotsPost.slots.previous && slotsPost.slots.previous.h === slotsPre.slots.current.h, [slotsPre, slotsPost]);
  await unlockUi(v, FILE_MASTER);
  await waitVault(v);
  const after2 = (await B.msg('UI_ENTRY_LIST')).entries;
  check('A128_ayni_dosya_tekrar_replace_kayit_cogaltmaz', after2.length === 2 && new Set(after2.map((e) => e.id)).size === 2, after2.length);

  // A123: yeniden export de acilir
  await openSettings(v);
  await v.locator('#btn-export').click();
  await dlg(v).locator('input[type="password"]').nth(0).fill(NEW_MASTER);
  await dlg(v).locator('input[type="password"]').nth(1).fill(NEW_MASTER);
  await dlg(v).locator('#exp-ack').check();
  const [dl2] = await Promise.all([v.waitForEvent('download', { timeout: 60000 }), dlg(v).getByRole('button', { name: 'Yedeği oluştur' }).click()]);
  const export2 = join(root, 'yedek2.ivault');
  await dl2.saveAs(export2);
  await v.locator('dialog[open]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);
  await v.locator('#btn-verify').click();
  await dlg(v).locator('input[type="file"]').setInputFiles(export2);
  await dlg(v).locator('input[type="password"]').fill(NEW_MASTER);
  await dlg(v).getByRole('button', { name: 'Doğrula' }).click();
  await v.locator('dialog[open]').waitFor({ state: 'detached', timeout: 40000 });
  check('A123_yeniden_export_de_acilir', /doğrulandı: 2 kayıt/.test((await v.locator('#backup-card [role="status"]').first().textContent()) ?? ''));

  // A035/A134: iki snapshot bozuk -> harici yedekle kurtarma
  await B.msg('UI_LOCK');
  await B.call('corrupt', 'current');
  await B.call('corrupt', 'previous');
  check('A035_iki_snapshot_bozuk', (await B.call('slots')).state === 'BOTH_INVALID');
  await v.reload();
  await v.getByRole('heading', { name: 'Kasa okunamıyor' }).waitFor({ timeout: 15000 });
  check('A035_otomatik_bos_kasa_veya_silme_yok', (await B.call('slots')).state === 'BOTH_INVALID' && !!(await B.call('slots')).slots.current);
  await v.getByRole('button', { name: 'Yedek dosyasından geri yükle…' }).click();
  await dlg(v).locator('input[type="file"]').setInputFiles(export2);
  await dlg(v).locator('input[type="password"]').fill(NEW_MASTER);
  await dlg(v).locator('#imp-ack').check();
  await dlg(v).getByRole('button', { name: 'Geri yükle' }).click();
  await v.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 60000 });
  const recSlots = await B.call('slots');
  check('A134_harici_yedekle_temiz_kurtarma_bozuk_veri_ayrilir', recSlots.state === 'OK' && !!recSlots.slots.corrupt, recSlots);
  await unlockUi(v, NEW_MASTER);
  await waitVault(v);
  check('A134_kurtarilan_kasa_acilir', (await entryCount(B)) === 2);

  // sizinti: IDB'de acik metin yok
  const leaks = await B.call('allBytesContain', ['servis-kullanici', 'gizli-magaza', 'GIZLI-NOT-W08', P1, P2, MASTER, FILE_MASTER, NEW_MASTER]);
  check('A121_kalici_depoda_acik_metin_yok', leaks.length === 0, leaks);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1200);
} finally {
  await A?.ctx.close().catch(() => {});
  await B?.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
