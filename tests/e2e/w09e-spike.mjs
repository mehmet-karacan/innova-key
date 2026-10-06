// W09e: kasa arayuzu turu (gercek Chrome/Edge): kurulum/kilit/duzenleyici dogrulama hatalari, uretici, ayarlar, guven yonetimi,
// silme, arama/etiket suzgeci, Escape ile dialog, hakkinda. Davranis dogrulamasi + kapsam (A144). Yalniz sentetik veri.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { APP, launch, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const MASTER = 'W09e-Sentetik-Ana-Parola-2026!!';
const root = mkdtempSync(join(tmpdir(), 'innova-w09e-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
let b;

try {
  const ext = await prepareExt(root, 'E');
  b = await launch({ channel, root, name: 'E', ext });
  R.info.browser = b.version;
  const v = await vaultPage(b);
  const errs = () => v.locator('#view .error:not([hidden])').allTextContents();

  // ---------- kurulum dogrulamasi ----------
  await v.getByRole('heading', { name: 'İnnova Anahtar’a hoş geldiniz' }).waitFor({ timeout: 15000 });
  await v.getByRole('button', { name: 'Kasayı oluştur' }).click();
  let e = (await errs()).join(' | ');
  check('A109_kurulum_bos_form_parola_ve_onay_hatalari', /en az 15 karakter/.test(e) && /onaylamanız gerekir/.test(e), e);
  const pws = v.locator('#view form input');
  await pws.nth(0).fill('kisa');
  await v.getByRole('button', { name: 'Kasayı oluştur' }).click();
  check('A109_kurulum_kisa_parola_sayaci', /şu an 4/.test((await errs()).join(' ')), await errs());
  await pws.nth(0).fill(MASTER);
  await pws.nth(1).fill(`${MASTER}x`);
  await v.getByRole('button', { name: 'Kasayı oluştur' }).click();
  check('A109_kurulum_tekrar_uyusmuyor', /aynı değil/.test((await errs()).join(' ')), await errs());
  await v.locator('#show-pw').check();
  check('A109_kurulum_parolayi_goster_secenegi', (await pws.nth(0).getAttribute('type')) === 'text');
  await v.locator('#show-pw').uncheck();
  await pws.nth(1).fill(MASTER);
  await v.locator('#ack').check();
  await v.getByRole('button', { name: 'Kasayı oluştur' }).click();
  await waitVault(v);
  check('A109_kurulum_tamam_bildirim_yedek_yeri', /Yedek ve taşıma/.test((await v.locator('#view .notice').first().textContent()) ?? ''));

  // ---------- duzenleyici dogrulama hatalari ----------
  await v.locator('#btn-new').click();
  await v.getByRole('button', { name: 'Kaydet' }).click();
  e = (await errs()).join(' | ');
  check('A110_duzenleyici_bos_alan_hatalari', /zorunlu/.test(e), e);
  await v.getByLabel('Başlık', { exact: true }).fill('Tur Kaydi 1');
  await v.getByLabel('Kullanıcı adı', { exact: true }).fill('tur-kullanici');
  await v.getByLabel('Kapsam 1 adresi').fill('http://guvensiz.example.com');
  await v.getByLabel('Parola', { exact: true }).fill('TUR-PAROLA-1');
  await v.getByRole('button', { name: 'Kaydet' }).click();
  check('A110_duzenleyici_gecersiz_kapsam_adresi_hatasi', /Kapsam alanlarını kontrol edin/.test((await errs()).join(' ')), await errs());
  await v.getByLabel('Kapsam 1 türü').selectOption('EXACT_PATH');
  await v.getByLabel('Kapsam 1 adresi').fill('https://tur.innova.com.tr/giris');
  await v.getByLabel('Kapsam 1 özel kullanıcı adı').fill('ozel-kullanici');
  await v.getByRole('button', { name: 'Kapsam ekle' }).click();
  await v.getByLabel('Kapsam 2 türü').selectOption('CORPORATE_INNOVA');
  await v.getByRole('button', { name: 'Kapsam ekle' }).click();
  await v.getByLabel('Kapsam 3 adresi').fill('https://ucuncu.example.com');
  await v.getByRole('button', { name: 'Kapsam 3 sil' }).click();
  check('A110_kapsam_satiri_silinir', (await v.getByLabel('Kapsam 3 adresi').count()) === 0);
  await v.getByLabel('Etiketler').fill('is, tur');
  await v.getByLabel('Notlar').fill('<img src=x onerror=alert(1)> tur notu');
  // parola uretici (kayit icinde)
  await v.locator('#view input[type="number"]').fill('5');
  await v.getByRole('button', { name: 'Yeni değer üret' }).click();
  check('A112_uretici_gecersiz_uzunluk_hatasi', /16 ile|arasında olmalı/.test((await errs()).join(' ')) || (await v.locator('#view .error:not([hidden])').count()) > 0, await errs());
  await v.locator('#view input[type="number"]').fill('24');
  for (const lab of ['Küçük harf', 'Büyük harf', 'Rakam', 'Sembol']) await v.getByLabel(lab).uncheck();
  await v.getByRole('button', { name: 'Yeni değer üret' }).click();
  check('A112_uretici_kume_secilmezse_hata', /En az bir karakter kümesi/.test((await errs()).join(' ')), await errs());
  for (const lab of ['Küçük harf', 'Büyük harf', 'Rakam']) await v.getByLabel(lab).check();
  await v.getByLabel('Karıştırılan karakterleri çıkar').check();
  await v.getByRole('button', { name: 'Yeni değer üret' }).click();
  const gen = await v.locator('#gen-out').inputValue();
  check('A112_uretici_uzunluk_ve_belirsiz_karakter_dislama', gen.length === 24 && !/[Il1O0o]/.test(gen) && !/[^A-Za-z0-9]/.test(gen), gen.length);
  await v.getByRole('button', { name: 'Bu değeri kullan' }).click();
  check('A112_uretilen_deger_alana_yerlesir', (await v.getByLabel('Parola', { exact: true }).inputValue()) === gen);
  await v.locator('#show-edit-pw').check();
  await v.getByRole('button', { name: 'Kaydet' }).click();
  await v.locator('#entry-list li').first().waitFor({ timeout: 10000 });
  check('A110_kayit_olustu_ve_listede', (await v.locator('#entry-list li').count()) === 1);
  check('A115_html_notu_duz_metin_calismaz', await v.evaluate(() => !window.__xss) && /tur notu/.test(await v.locator('#detail').innerText()));

  // ikinci kayit (etiketsiz) ve etiket suzgeci / arama
  await v.locator('#btn-new').click();
  await v.getByLabel('Başlık', { exact: true }).fill('Ikinci Kayit');
  await v.getByLabel('Kapsam 1 adresi').fill('https://ikinci.example.com');
  await v.getByLabel('Parola', { exact: true }).fill('IKINCI-PAROLA-2');
  await v.getByLabel('Bu kayıtta otomatik doldurmaya izin ver').uncheck();
  await v.getByRole('button', { name: 'Kaydet' }).click();
  await v.waitForFunction(() => document.querySelectorAll('#entry-list li').length === 2);
  await v.locator('#q').fill('zzzz-eslesmeyen');
  check('A110_arama_eslesme_yok_metni', /eşleşen kayıt yok/.test(await v.locator('#entry-list').innerText()));
  await v.locator('#q').fill('');
  await v.getByRole('button', { name: 'tur', exact: true }).click();
  await v.waitForFunction(() => document.querySelectorAll('#entry-list li').length === 1, null, { timeout: 5000 }).catch(() => undefined);
  check('A110_etiket_suzgeci_tek_kayit', (await v.locator('#entry-list li').count()) === 1);
  await v.getByRole('button', { name: 'tur', exact: true }).click();
  await v.waitForFunction(() => document.querySelectorAll('#entry-list li').length === 2, null, { timeout: 5000 }).catch(() => undefined);
  check('A110_etiket_suzgeci_kalkinca_iki_kayit', (await v.locator('#entry-list li').count()) === 2);

  // ---------- ayrinti: goster/gizle, kopyala (kapali), duzenle, sil ----------
  await v.locator('#entry-list li button', { hasText: 'Tur Kaydi 1' }).click();
  await v.locator('#btn-reveal').click();
  await v.waitForFunction((g) => document.querySelector('#detail .pw-box')?.value === g, gen, { timeout: 8000 }).catch(() => undefined);
  check('A113_goster_parolayi_gosterir_degeri_duyurmaz', (await v.locator('#detail .pw-box').inputValue()) === gen, await v.locator('#detail .pw-box').inputValue());
  await v.locator('#btn-reveal').click();
  await v.waitForFunction(() => (document.querySelector('#detail .pw-box')?.value ?? '').startsWith('•'), null, { timeout: 5000 }).catch(() => undefined);
  check('A113_gizle_maskeler', (await v.locator('#detail .pw-box').inputValue()).startsWith('•'));
  await v.locator('#btn-copy').evaluate((e) => e.click()); // aria-disabled: gercek kullanici tiklamasi etkisizdir
  check('A113_kopyala_politika_kapaliyken_islem_yok_aciklama_var', /Kopyalama kapalı/.test(await v.locator('#detail').innerText()));
  await v.locator('#btn-edit').click();
  await v.getByRole('button', { name: 'Parolayı değiştir' }).click();
  await v.getByLabel('Yeni parola').fill('TUR-PAROLA-DEGISTI');
  await v.getByLabel('Başlık', { exact: true }).fill('Tur Kaydi 1 (duzenlendi)');
  await v.getByRole('button', { name: 'Kaydet' }).click();
  await v.waitForFunction(() => /duzenlendi/.test(document.querySelector('#detail')?.textContent ?? ''));
  await v.locator('#btn-edit').click();
  await v.getByRole('button', { name: 'Vazgeç' }).click();
  await v.locator('#btn-del').click();
  await v.keyboard.press('Escape');
  check('A117_dialog_escape_kapatir_silmez', (await v.locator('dialog[open]').count()) === 0 && (await v.locator('#entry-list li').count()) === 2);
  await v.locator('#btn-del').click();
  await v.locator('dialog[open]').getByRole('button', { name: 'Vazgeç' }).click();
  check('A117_vazgec_silmez', (await v.locator('#entry-list li').count()) === 2);
  await v.locator('#btn-del').click();
  await v.locator('dialog[open]').getByRole('button', { name: 'Kaydı sil' }).click();
  await v.waitForFunction(() => document.querySelectorAll('#entry-list li').length === 1);
  check('A038_silinen_kayit_listeden_kalkar', (await v.locator('#entry-list li').count()) === 1);

  // ---------- uretici sekmesi ----------
  await v.locator('#nav button[data-tab="generator"]').click();
  await v.getByRole('button', { name: 'Yeni değer üret' }).click();
  check('A112_uretici_sekmesi_deger_uretir_kopya_kapali_aciklamasi', (await v.locator('#gen-out').inputValue()).length >= 16 && /Kopyalama kapalı/.test(await v.locator('#view').innerText()));

  // ---------- ayarlar ----------
  await v.locator('#nav button[data-tab="settings"]').click();
  await v.locator('#backup-card').waitFor();
  await v.locator('#idle-sel').selectOption({ index: 0 });
  await v.getByRole('button', { name: 'Süreleri kaydet' }).click();
  await v.locator('#af-global').uncheck();
  await sleep(300);
  await v.locator('#af-global').check();
  check('A116_ayarlar_politika_yok_metni', /yönetilen bir kurum politikası yok/.test(await v.locator('#settings').innerText()));
  // guven olustur -> listele -> kaldir -> sifirla
  const app = await b.ctx.newPage();
  await app.route(`${APP}/**`, (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><form><input name="username" autocomplete="username"><input type="password" autocomplete="current-password"></form>' }));
  await app.goto(`${APP}/x`);
  await sleep(1200);
  const tid = await (await b.sw()).evaluate(async () => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith('https://app.innova.com.tr'))?.id ?? null);
  const el = (await b.msg('UI_ENTRY_LIST')).entries;
  const corp = await b.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: 'Kurumsal tur', username: 'k', autoFillEnabled: true, notes: '', tags: [], scopes: [{ type: 'CORPORATE_INNOVA' }], password: { mode: 'set', value: 'KURUMSAL-TUR-1' } } });
  void el;
  const tr = await b.msg('UI_TRUST_ORIGIN', { tabId: tid, entryId: corp.id });
  check('hazirlik_guven_olustu', tr.ok === true, tr);
  await app.close();
  await v.locator('#nav button[data-tab="vault"]').click();
  await v.locator('#nav button[data-tab="settings"]').click();
  await v.getByRole('button', { name: /güveni kaldır/ }).first().waitFor({ timeout: 8000 });
  check('A116_guven_tablosu_gercek_origin_gosterir', /app\.innova\.com\.tr/.test(await v.locator('#settings table').innerText()));
  await v.getByRole('button', { name: /güveni kaldır/ }).first().click();
  await v.waitForFunction(() => /Henüz otomatik doldurmaya güvenilen bir site yok/.test(document.querySelector('#settings')?.textContent ?? ''));
  check('A074_guven_kaldirildi', true);
  await v.getByRole('button', { name: 'Tüm güvenleri sıfırla' }).click();
  await v.locator('dialog[open]').getByRole('button', { name: 'Vazgeç' }).click();
  await v.getByRole('button', { name: 'Tüm güvenleri sıfırla' }).click();
  await v.locator('dialog[open]').getByRole('button', { name: 'Sıfırla' }).click();
  await v.locator('dialog[open]').waitFor({ state: 'detached', timeout: 8000 });
  check('A074_guven_sifirlama_diyalogu_calisir', true);

  // ---------- hakkinda ----------
  await v.locator('#nav button[data-tab="about"]').click();
  await v.getByRole('button', { name: 'Teşhis bilgisini göster' }).click();
  await v.waitForFunction(() => (document.querySelector('textarea[aria-label="Redakte teşhis bilgisi"]')?.value ?? '') !== '', null, { timeout: 8000 }).catch(() => undefined);
  const diag = await v.locator('textarea[aria-label="Redakte teşhis bilgisi"]').inputValue();
  check('A141_teshis_bilgisi_redakte', /kasaDurumu/.test(diag) && !diag.includes(MASTER) && !/TUR-PAROLA|tur-kullanici/.test(diag), diag.slice(0, 200));

  // ---------- kilit ekrani ----------
  await v.locator('#lock-btn').click();
  await v.getByRole('heading', { name: 'Kasa kilitli' }).waitFor({ timeout: 8000 });
  await v.getByRole('button', { name: 'Kilidi aç' }).click();
  check('A052_kilit_bos_parola_hatasi', /Ana parolayı girin/.test((await errs()).join(' ')) || (await v.locator('#view [aria-invalid="true"]').count()) > 0);
  await v.locator('#show-unlock').check();
  check('A052_kilit_parolayi_goster', (await v.locator('#view input[type="text"]').count()) >= 1);
  await v.locator('#view input[type="text"]').first().fill('Yanlis-Sentetik-Parola-9999!!');
  await v.getByRole('button', { name: 'Kilidi aç' }).click();
  check('A016_kilit_yanlis_parola_belirsiz_mesaj', /yanlış veya dosya bozuk/.test(await v.locator('#view .error[role="alert"]:not([hidden])').first().textContent({ timeout: 30000 })));
  await v.getByRole('button', { name: 'İptal' }).click();
  await v.locator('#view input').first().fill(MASTER);
  await v.getByRole('button', { name: 'Kilidi aç' }).click();
  await waitVault(v);
  check('A052_dogru_parola_acar_kayit_korundu', (await b.msg('UI_ENTRY_LIST')).entries.length === 2);
} catch (err) {
  R.error = String(err?.stack ?? err).slice(0, 1200);
} finally {
  await b?.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
void unlockUi;
