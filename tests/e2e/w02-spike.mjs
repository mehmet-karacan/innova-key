// W02 gercek tarayici dogrulamasi. Calistirma: node tests/e2e/w02-spike.mjs [chrome|msedge]
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const channel = process.argv[2] ?? 'chrome';
const profile = mkdtempSync(join(tmpdir(), 'innova-w02-'));
const ext = join(profile, 'ext');
cpSync(resolve(process.env['INNOVA_EXT_DIR'] ?? 'dist/extension'), ext, { recursive: true }); // paket kopyalanir, yalniz probe dosyalari eklenir
await build({
  entryPoints: { probe2: 'tests/e2e/w02-probe.ts' }, outdir: ext, bundle: true, format: 'esm', target: 'chrome120',
  platform: 'browser', logLevel: 'silent',
});
writeFileSync(join(ext, 'probe2.html'), '<!doctype html><meta charset="utf-8"><title>probe2</title><script type="module" src="probe2.js"></script>');

const results = {};
let ctx;
try {
  ctx = await chromium.launchPersistentContext(profile, {
    channel, headless: false,
    args: ['--enable-unsafe-extension-debugging', '--no-first-run', '--no-default-browser-check'],
    ignoreDefaultArgs: ['--disable-extensions', '--enable-automation'],
  });
  const cdp = await ctx.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: ext });
  results.browserVersion = ctx.browser().version();
  const page = await ctx.newPage();
  await page.goto(`chrome-extension://${id}/probe2.html`);
  await page.waitForFunction(() => document.body.dataset.result, null, { timeout: 90000 });
  Object.assign(results, JSON.parse(await page.evaluate(() => document.body.dataset.result)));
} catch (e) {
  results.error = String(e?.message ?? e).slice(0, 500);
} finally {
  await ctx?.close().catch(() => {});
  rmSync(profile, { recursive: true, force: true });
}
const expected = { 'REF-KDF-01': true, 'REF-KDF-02': true, 'REF-FORMAT-01': true, refOpens: true, idbPersisted: true, idbNoPlaintext: true, wrongPassword: 'AUTH_FAILED', previousExists: true };
results.allExpected = Object.entries(expected).every(([k, v]) => results[k] === v);
console.log(JSON.stringify(results, null, 2));
process.exit(results.allExpected && !results.error ? 0 : 1);
