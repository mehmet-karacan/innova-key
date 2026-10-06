// A046 (ELLE ADIM GEREKTIRIR): gercek isletim sistemi ekran kilidi. Uzanti paketten acilir ve sahte "bosta" katmani (idle-stub) KULLANILMAZ:
// chrome.idle gercek Windows oturum kilidini bildirir. Elle adim: kasa aciksa Win+L ile ekrani kilitleyip kendi oturumunuzla geri acin; sonra KONTROL.txt olusturulur.
// Windows oturum bilgileriniz bu betige/otomasyona hicbir sekilde ulasmaz.
import { spawnSync } from 'node:child_process';
import { build } from 'esbuild';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { launch, sleep, vaultPage, waitVault } from '../lib/browser.mjs';

const OUT = process.argv[2];
const M = 'A046-Ana-Parola-Sentetik-2026!!';
const zipDir = mkdtempSync(join(tmpdir(), 'innova-a046zip-'));
spawnSync(join(process.env['SystemRoot'] ?? 'C:/Windows', 'System32', 'tar.exe'), ['-xf', resolve('dist/innova-anahtar-0.0.1.zip'), '-C', zipDir]);
const root = mkdtempSync(join(tmpdir(), 'innova-a046-'));
// prepareExt'in aksine idle-stub UYGULANMAZ: yalniz mesaj kopruusu (probe) eklenir
const ext = join(root, 'A', 'ext');
mkdirSync(join(root, 'A'), { recursive: true });
cpSync(zipDir, ext, { recursive: true });
await build({ entryPoints: { probe9: 'tests/e2e/w09-probe.ts' }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120', platform: 'browser', logLevel: 'silent' });
writeFileSync(join(ext, 'probe9.html'), '<!doctype html><meta charset="utf-8"><title>probe9</title><script type="module" src="probe9.js"></script>');
const b = await launch({ channel: 'chrome', root, name: 'A', ext, appRoute: false });
mkdirSync(OUT, { recursive: true });
const R = { checks: {}, info: { browser: b.version } };
const check = (n, ok, d) => { R.checks[n] = ok === true; if (ok !== true) R.info[`${n}_detail`] = d; };
const sw = await b.sw();
const v = await vaultPage(b);
await v.getByRole('heading', { name: 'İnnova Anahtar’a Hoş Geldiniz' }).waitFor({ timeout: 15000 });
const f = v.locator('#view form input');
await f.nth(0).fill(M);
await f.nth(1).fill(M);
await v.locator('#ack').check();
await v.getByRole('button', { name: 'Kasayı Oluştur' }).click();
await waitVault(v);
await v.locator('#btn-new').click();
await v.getByLabel('Başlık', { exact: true }).fill('OS Kilit Testi');
await v.getByLabel('Parola', { exact: true }).fill('A046-SENTETIK-PAROLA-1');
await v.getByLabel('Site 1 adresi').fill('https://oskilit.example.org');
await v.getByRole('button', { name: 'Kaydet', exact: true }).click();
await v.waitForFunction(() => [...document.querySelectorAll('#entry-list li button')].some((x) => x.textContent.includes('OS Kilit')), null, { timeout: 10000 });
// gercek chrome.idle olaylarini arka planda kaydet (uzantinin kendi dinleyicisine ek, yalniz gozlem)
await sw.evaluate(() => {
  globalThis.__idleLog = [];
  chrome.idle.onStateChanged.addListener((s) => globalThis.__idleLog.push({ s, t: Date.now() }));
});
const before = await b.msg('UI_STATUS');
const listBefore = await b.msg('UI_ENTRY_LIST');
check('hazirlik_kasa_acik_ve_listelenebilir', before.state === 'UNLOCKED' && listBefore.ok === true && listBefore.entries.length === 1, { before: before.state });
const q0 = await sw.evaluate(async () => chrome.idle.queryState(15));
check('hazirlik_idle_stub_yok_gercek_idle_active', q0 === 'active', q0);
writeFileSync(join(OUT, 'HAZIR.txt'), 'ok');
console.log('HAZIR');

for (let loop = 0; loop < 3000; loop++) {
  if (existsSync(join(OUT, 'KAPAT.txt'))) break;
  if (existsSync(join(OUT, 'KONTROL.txt'))) {
    rmSync(join(OUT, 'KONTROL.txt'));
    const log = await sw.evaluate(() => globalThis.__idleLog ?? []);
    R.info.idleLog = log.map((x) => x.s);
    check('A046_gercek_isletim_sistemi_kilit_olayi_alindi', log.some((x) => x.s === 'locked'), R.info.idleLog);
    const st = await b.msg('UI_STATUS');
    check('A046_kilit_olayindan_sonra_kasa_kilitli', st.state === 'LOCKED', st.state);
    const l = await b.msg('UI_ENTRY_LIST');
    check('A046_kilitliyken_yeni_sir_islemi_reddedilir', l.ok === false && l.code === 'LOCKED', l);
    const sess = await sw.evaluate(async () => Object.keys(await chrome.storage.session.get(null)));
    check('A046_oturum_anahtari_silindi', !sess.includes('dek'), sess);
    R.allPassed = Object.values(R.checks).every(Boolean);
    writeFileSync(join(OUT, 'SONUC.json'), JSON.stringify(R, null, 2));
  }
  await sleep(1000);
}
await b.ctx.close();
