// W01 gercek tarayici spike: yuklu Chrome'a CDP Extensions.loadUnpacked ile paketli uzantiyi yukler.
// Calistirma: node tests/e2e/w01-spike.mjs  (once npm run build)
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const channel = process.argv[2] ?? 'chrome';
const profile = mkdtempSync(join(tmpdir(), 'innova-w01-'));
// Paket kopyalanir; yalniz probe.html/probe.js eklenir (manifest ve diger dosyalar degismez).
const ext = join(profile, 'ext');
cpSync(resolve(process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'), ext, { recursive: true });
await build({ entryPoints: { probe1: 'tests/e2e/w01-probe.ts' }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120', platform: 'browser', logLevel: 'silent' });
writeFileSync(join(ext, 'probe1.html'), '<!doctype html><meta charset="utf-8"><title>probe1</title><script type="module" src="probe1.js"></script>');
writeFileSync(join(ext, 'probe.html'), '<!doctype html><meta charset="utf-8"><title>probe</title><script type="module" src="probe.js"></script>');
writeFileSync(join(ext, 'probe.js'), `
const o = {};
try { o.eval = String(eval('1+1')); } catch (e) { o.eval = 'BLOCKED:' + e.name; }
try { o.newFunction = String(new Function('return 1')()); } catch (e) { o.newFunction = 'BLOCKED:' + e.name; }
try { o.wasm = String(WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0]))); await WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0])); o.wasmCompile = 'OK'; } catch (e) { o.wasmCompile = 'ERR:' + e.name; }
try { await fetch('https://example.invalid/x'); o.fetch = 'ALLOWED'; } catch (e) { o.fetch = 'BLOCKED:' + e.name; }
document.body.dataset.result = JSON.stringify(o);
`);
const results = {};
let ctx;
try {
  ctx = await chromium.launchPersistentContext(profile, {
    channel,
    headless: false,
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  const browser = ctx.browser();
  const cdp = await browser.newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: ext });
  results.extensionId = id;
  results.browserVersion = browser.version();

  // UI sayfasi: ping, session probe, KDF (strict CSP altinda WASM)
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${id}/probe1.html`);
  await page.waitForFunction(() => document.body.dataset.ready === '1');
  results.ping = await page.evaluate(() => globalThis.__w01.ping());
  results.sessionProbe = await page.evaluate(() => globalThis.__w01.sessionProbe());
  results.kdfHex = await page.evaluate(async () => {
    const hex = (u) => Array.from(u, (b) => b.toString(16).padStart(2, '0')).join('');
    const pwd = 'Innova Anahtar - SENTETIK TEST - 2026!';
    const salt = Uint8Array.from({ length: 16 }, (_, i) => i);
    return hex(await globalThis.__w01.derive(pwd, salt));
  });
  results.kdfMatchesRef = results.kdfHex === '52a0f53e933f562e76e8c17ea43935d466cb31a150b26a245355ae62c8c0f210';

  // Content script: sahte HTTPS sayfasina enjekte et, documentId'li el sikisma
  // (gercek ag/siteye istek yok; route ile yerel HTML)
  await ctx.route('https://fixture.innova.com.tr/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>f</title><p>fixture</p>' }));
  const web = await ctx.newPage();
  await web.goto('https://fixture.innova.com.tr/');
  const sw = ctx.serviceWorkers().find((w) => w.url().includes(id)) ?? (await ctx.waitForEvent('serviceworker'));
  results.swUrl = sw.url();
  results.sessionAccessFromPage = await web.evaluate(() => typeof chrome === 'undefined' || !chrome.storage ? 'NO_CHROME_STORAGE_IN_PAGE' : 'HAS_STORAGE');
  results.csp = await sw.evaluate(() => chrome.runtime.getManifest().content_security_policy.extension_pages);

  // CSP negatifleri (A005): eval, inline script, uzak script engellenmeli
  results.cspNegatives = await page.evaluate(async () => {
    const o = {};
    const viol = [];
    document.addEventListener('securitypolicyviolation', (e) => viol.push(e.violatedDirective));
    window.__inline = 'NOT_RUN';
    const s = document.createElement('script');
    s.textContent = 'window.__inline = "RAN"';
    document.head.append(s);
    const r = document.createElement('script');
    r.src = 'https://example.invalid/x.js';
    document.head.append(r);
    await new Promise((res) => setTimeout(res, 500));
    o.inlineScript = window.__inline === 'RAN' ? 'EXECUTED' : 'BLOCKED';
    o.violations = [...new Set(viol)];
    return o;
  });

  const probe = await ctx.newPage();
  await probe.goto(`chrome-extension://${id}/probe.html`);
  await probe.waitForFunction(() => document.body.dataset.result);
  results.cspNegatives.packagedScriptProbe = JSON.parse(await probe.evaluate(() => document.body.dataset.result));

  // Content script baglami (isolated world): el sikisma, yetki siniri, session erisimi
  results.contentScript = await sw.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ url: 'https://fixture.innova.com.tr/*' });
    const [r] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        const id = () => crypto.randomUUID();
        const out = {};
        out.hello = await chrome.runtime.sendMessage({ protocolVersion: 1, requestId: id(), type: 'CS_HELLO' });
        out.uiPingFromCs = await chrome.runtime.sendMessage({ protocolVersion: 1, requestId: id(), type: 'UI_PING' });
        out.sessionProbeFromCs = await chrome.runtime.sendMessage({ protocolVersion: 1, requestId: id(), type: 'UI_SESSION_PROBE' });
        try { out.sessionRead = await chrome.storage.session.get('probe'); } catch (e) { out.sessionRead = 'ERR: ' + String(e.message).slice(0, 120); }
        return out;
      },
    });
    return r.result;
  });

  // Service worker'i durdur ve yeniden uyandir (idle sonrasi yeniden aciliş)
  const swTarget = await cdp.send('Target.getTargets');
  const swInfo = swTarget.targetInfos.find((t) => t.type === 'service_worker' && t.url.includes(id));
  if (swInfo) await cdp.send('Target.closeTarget', { targetId: swInfo.targetId });
  results.pingAfterSwRestart = await page.evaluate(() => globalThis.__w01.ping());
  results.sessionAfterSwRestart = await page.evaluate(() => globalThis.__w01.sessionProbe());
} catch (e) {
  results.error = String(e?.message ?? e).slice(0, 600);
} finally {
  await ctx?.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 2));
process.exit(results.error ? 1 : 0);
