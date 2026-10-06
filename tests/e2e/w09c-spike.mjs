// W09c: guncelleme (A155) ve geri donus siniri (A156). Calistirma: node tests/e2e/w09c-spike.mjs [chrome|msedge] [eski-commit]
// ESKI surum: git archive ile bir onceki gelistirme noktasi kendi build'iyle derlenir; ayni profil + ayni uzanti yoluna yeni build konur (yerinde guncelleme).
// Sinir: gercek magaza / yonetilen politika guncellemesi degil, "ayni yola dosya degistir + yeniden yukle" simulasyonudur (W10'da gercek yol).
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { APP, launch, prepareExt, sleep, unlockUi, vaultPage, waitVault } from './lib/browser.mjs';

const channel = process.argv[2] ?? 'chrome';
const OLD_COMMIT = process.argv[3] ?? 'b8b84f1'; // "Faz6 tamamlandi: W05 tam kasa arayuzu" (kasa+UI+cihaz guveni var; W06-W08 yok)
const MASTER = 'W09c-Sentetik-Ana-Parola-2026!!';
const U1 = 'w09c-kullanici-1';
const P1 = 'W09C-PAROLA-AAA111';
const root = mkdtempSync(join(tmpdir(), 'innova-w09c-'));
const R = { checks: {}, info: {} };
const check = (name, ok, detail) => { R.checks[name] = ok === true; if (ok !== true) R.info[`${name}_detail`] = detail; };
let b;

try {
  // ---------- eski surumu derle ----------
  const oldDir = join(root, 'old');
  mkdirSync(oldDir, { recursive: true });
  const ar = spawnSync('git', ['archive', '--format=tar', OLD_COMMIT], { maxBuffer: 256 * 1024 * 1024 });
  if (ar.status !== 0) throw new Error(`git archive basarisiz: ${String(ar.stderr)}`);
  const ex = spawnSync('tar', ['-x', '-C', oldDir], { input: ar.stdout });
  if (ex.status !== 0) throw new Error(`tar acma basarisiz: ${String(ex.stderr)}`);
  symlinkSync(resolve('node_modules'), join(oldDir, 'node_modules'), 'junction');
  const bld = spawnSync(process.execPath, ['scripts/build.mjs'], { cwd: oldDir, encoding: 'utf8' });
  if (bld.status !== 0) throw new Error(`eski build basarisiz: ${bld.stderr}`);
  const oldManifest = JSON.parse(readFileSync(join(oldDir, 'dist/extension/manifest.json'), 'utf8'));
  const newManifest = JSON.parse(readFileSync(`${process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'}/manifest.json`, 'utf8'));
  R.info.oldCommit = OLD_COMMIT;
  R.info.versions = { old: oldManifest.version, new: newManifest.version };
  const oldCore = readFileSync(join(oldDir, 'dist/extension/core.js'), 'utf8');
  check('A155_eski_build_gercekten_eski_W08_oncesi', !oldCore.includes('UI_EXPORT_BEGIN') && !oldCore.includes('UI_CANDIDATE_LIST'), 'eski build yeni ozellikleri iceriyor');

  // ---------- eski surumle kasa olustur (gercek arayuz) ----------
  const ext = await prepareExt(root, 'U', { srcDir: join(oldDir, 'dist/extension') });
  b = await launch({ channel, root, name: 'U', ext });
  R.info.browser = b.version;
  const idOld = b.id;
  let v = await vaultPage(b);
  await v.getByRole('heading', { name: 'İnnova Anahtar’a Hoş Geldiniz' }).waitFor({ timeout: 15000 });
  await v.locator('#view input[type="password"]').nth(0).fill(MASTER);
  await v.locator('#view input[type="password"]').nth(1).fill(MASTER);
  await v.locator('#ack').check();
  await v.getByRole('button', { name: 'Kasayı Oluştur' }).click();
  await waitVault(v);
  const s1 = await b.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: 'Guncelleme-1', username: U1, autoFillEnabled: true, notes: 'eski surum notu', tags: ['etiket'], scopes: [{ type: 'EXACT_ORIGIN', origin: APP }], password: { mode: 'set', value: P1 } } });
  const s2 = await b.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: 'Guncelleme-2', username: 'ikinci', autoFillEnabled: true, notes: '', tags: [], scopes: [{ type: 'CORPORATE_INNOVA' }], password: { mode: 'set', value: 'W09C-IKINCI-222' } } });
  check('hazirlik_eski_surumde_iki_kayit', s1.ok === true && s2.ok === true, [s1, s2]);
  const appPage = await b.ctx.newPage();
  await appPage.goto(`${APP}/login`);
  await sleep(1500);
  const tab = await (await b.sw()).evaluate(async (pre) => (await chrome.tabs.query({})).find((t) => (t.url ?? '').startsWith(pre))?.id ?? null, `${APP}/login`);
  const entryId = s1.id;
  const trust = await b.msg('UI_TRUST_ORIGIN', { tabId: tab, entryId });
  check('hazirlik_eski_surumde_cihaz_guveni', trust.ok === true, trust);
  const oldHeader = await b.ctx.pages()[0].evaluate(() => 1); // probe sayfasi acik
  void oldHeader;
  const slotsOld = await b.call('slots');
  await appPage.close();
  await b.ctx.close();
  b = null;

  // ---------- yerinde guncelleme: AYNI yol, AYNI profil, yeni build ----------
  rmSync(ext, { recursive: true, force: true });
  await prepareExt(root, 'U'); // yeni dist/extension (+ probe) ayni root/U/ext yoluna
  b = await launch({ channel, root, name: 'U', ext });
  check('A155_ayni_uzanti_kimligi_yeni_build_ayni_yol', b.id === idOld, { eski: idOld, yeni: b.id });
  const slotsNew = await b.call('slots');
  check('A155_guncelleme_kasa_baytlarina_dokunmadi', JSON.stringify(slotsNew) === JSON.stringify(slotsOld), { slotsOld, slotsNew });
  const stBoot = await b.msg('UI_STATUS');
  check('A155_session_kilitli_baslar', stBoot.ok === true && stBoot.state === 'LOCKED', stBoot);
  v = await vaultPage(b);
  await v.getByRole('heading', { name: 'Kasa Kilitli' }).waitFor({ timeout: 15000 });
  await unlockUi(v, 'Yanlis-Sentetik-Parola-12345!!');
  const wrong = await v.locator('#view .error[role="alert"]:not([hidden])').first().textContent({ timeout: 40000 }).catch(() => '');
  check('A155_yanlis_master_acmaz', (wrong ?? '').length > 0 && (await b.call('slots')).state === 'OK');
  await unlockUi(v, MASTER);
  await waitVault(v);
  const list = (await b.msg('UI_ENTRY_LIST')).entries;
  check('A155_dogru_master_ile_acilir_iki_kayit_ayni', list.length === 2 && list.map((e) => e.title).sort().join() === 'Guncelleme-1,Guncelleme-2', list);
  const rv = await b.msg('UI_ENTRY_REVEAL', { id: list.find((e) => e.title === 'Guncelleme-1').id });
  check('A155_parola_degeri_korundu', rv.password === P1, rv.code);
  const g1 = await b.msg('UI_ENTRY_GET', { id: list.find((e) => e.title === 'Guncelleme-1').id });
  check('A155_not_etiket_kapsam_korundu', g1.entry.notes === 'eski surum notu' && g1.entry.tags.join() === 'etiket' && g1.entry.scopes[0].origin === APP, g1.entry);
  const tl = await b.msg('UI_TRUST_LIST');
  check('A155_cihaz_guveni_korundu', tl.ok && tl.deviceStatus === 'OK' && tl.trusts.length === 1, tl);
  const p2 = await b.ctx.newPage();
  let filled = false;
  for (let i = 0; i < 4 && !filled; i++) {
    await p2.bringToFront();
    await p2.goto(`${APP}/login`);
    await sleep(2800);
    filled = await p2.evaluate(() => document.querySelector('input[type="password"]').value) === P1;
  }
  check('A155_yeni_surumde_eski_guven_ile_otomatik_doldurma_calisir', filled);
  await p2.close();
  const sv = await b.msg('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: 'Yeni-surumde', username: 'yeni', autoFillEnabled: true, notes: '', tags: [], scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://yeni.innova.com.tr' }], password: { mode: 'set', value: 'W09C-YENI-333' } } });
  check('A155_yeni_surum_eski_kasaya_yazabilir', sv.ok === true, sv);

  // ---------- A156: daha yeni biçim / şema ----------
  // guvenli donus icin once yedek al (gercek arayuz)
  await v.locator('#nav button[data-tab="settings"]').click();
  await v.locator('#backup-card').waitFor();
  await v.locator('#btn-export').click();
  await v.locator('dialog[open] input[type="password"]').nth(0).fill(MASTER);
  await v.locator('dialog[open] input[type="password"]').nth(1).fill(MASTER);
  await v.locator('dialog[open] #exp-ack').check();
  const [dl] = await Promise.all([v.waitForEvent('download', { timeout: 60000 }), v.locator('dialog[open]').getByRole('button', { name: 'Yedeği Oluştur' }).click()]);
  const backup = join(root, 'geri-donus.ivault');
  await dl.saveAs(backup);
  await v.locator('dialog[open]').waitFor({ state: 'detached', timeout: 10000 }).catch(() => undefined);

  await b.msg('UI_LOCK');
  await b.call('makeFutureFormat');
  const slotsFuture = await b.call('slots');
  check('A156_daha_yeni_bicim_UNSUPPORTED_durumu', slotsFuture.state === 'UNSUPPORTED', slotsFuture);
  await v.reload();
  await v.getByRole('heading', { name: 'Kasa Daha Yeni Bir Sürümle Oluşturulmuş' }).waitFor({ timeout: 15000 });
  const vt = await v.locator('#view').innerText();
  check('A156_arayuz_guvenli_geri_donus_prosedurunu_anlatir', /hiçbir şey yazmadı/.test(vt) && /Şifreli Yedek Al/.test(vt) && /yedekten geri yükleyin/.test(vt), vt.slice(0, 300));
  const begin = await b.msg('UI_UNLOCK_BEGIN', { mode: 'unlock' });
  check('A156_kilit_acma_desteklenmeyen_biçim_kodu_ile_durur', begin.ok === false && begin.code === 'UNSUPPORTED_FORMAT', begin);
  const setup = await b.msg('UI_SETUP_BEGIN');
  check('A156_bos_kasa_kurulumu_reddedilir', setup.ok === false, setup);
  const rec = await b.msg('UI_RECOVER_BEGIN');
  check('A156_onceki_goruntuye_sessiz_donus_sunulmaz', rec.ok === false && rec.code === 'NOT_AVAILABLE', rec);
  check('A156_hicbir_sey_yazilmadi_slotlar_ayni', JSON.stringify(await b.call('slots')) === JSON.stringify(slotsFuture));

  // guvenli donus: yedekten geri yukle (bozuk/yeni kopya silinmez, ayri saklanir)
  await v.getByRole('button', { name: 'Yedek Dosyasından Geri Yükle…' }).click();
  await v.locator('dialog[open] input[type="file"]').setInputFiles(backup);
  await v.locator('dialog[open] input[type="password"]').fill(MASTER);
  await v.locator('dialog[open] #imp-ack').check();
  await v.locator('dialog[open]').getByRole('button', { name: 'Geri Yükle' }).click();
  await v.getByRole('heading', { name: 'Kasa Kilitli' }).waitFor({ timeout: 60000 });
  const slotsBack = await b.call('slots');
  check('A156_yedekten_geri_donus_calisir_yeni_biçimli_kopya_ayri_saklanir', slotsBack.state === 'OK' && !!slotsBack.slots.corrupt, slotsBack);
  await unlockUi(v, MASTER);
  await waitVault(v);
  check('A156_geri_donus_sonrasi_kayitlar_yedekteki_halde', (await b.msg('UI_ENTRY_LIST')).entries.length === 3);

  // sema surumu (IndexedDB meta) daha yeni: depo hic acilmaz, veri degismez
  await b.msg('UI_LOCK');
  await b.call('setSchemaVersion', 99);
  const rawBefore = await b.call('slots').catch(() => null); // probe VaultRepository.open -> UNSUPPORTED_SCHEMA firlatir
  check('A156_sema_99_probe_deposu_da_acamaz', rawBefore === null);
  await b.ctx.close();
  b = await launch({ channel, root, name: 'U', ext }); // cekirdek yeniden baslar, depo acilisi basarisiz olur
  const stSchema = await b.msg('UI_VAULT_STATE').catch(() => ({ ok: false }));
  check('A156_sema_99_cekirdek_UNSUPPORTED_SCHEMA_bildirir', stSchema.ok === false && stSchema.code === 'UNSUPPORTED_SCHEMA', stSchema);
  v = await vaultPage(b);
  await v.getByRole('heading', { name: 'Kasa Daha Yeni Bir Sürümle Oluşturulmuş' }).waitFor({ timeout: 15000 });
  check('A156_sema_99_arayuz_guvenli_durur', true);
  const metaVersion = await v.evaluate(() => new Promise((res) => { const r = indexedDB.open('innova-anahtar'); r.onsuccess = () => { const g = r.result.transaction('meta').objectStore('meta').get('schema'); g.onsuccess = () => { r.result.close(); res(g.result.version); }; }; }));
  check('A156_sema_99_veri_depo_degismedi', metaVersion === 99, metaVersion);
} catch (e) {
  R.error = String(e?.stack ?? e).slice(0, 1200);
} finally {
  await b?.ctx.close().catch(() => {});
  rmSync(root, { recursive: true, force: true });
}
R.allPassed = !R.error && Object.values(R.checks).every(Boolean);
console.log(JSON.stringify(R, null, 2));
process.exit(R.allPassed ? 0 : 1);
// kullanilmayan iceri aktarmalar icin sessiz referans
void cpSync; void writeFileSync;
