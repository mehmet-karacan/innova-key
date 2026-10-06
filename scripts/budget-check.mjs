// A147: paket hafifligi butceleri GERCEK build ciktisindan olculur. Asim varsa FAIL (ADR olmadan gecmez).
// Butceler (AKTIF_GOREV 15.4): ZIP <= 3 MiB; content script <= 100 KiB (minified ham JS); content script KDF/UI icermez.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const dir = process.env['INNOVA_OUT'] ?? 'dist/extension';
const pkg = existsSync('artifacts/package/manifest.json') ? JSON.parse(readFileSync('artifacts/package/manifest.json', 'utf8')) : null;
const sizes = Object.fromEntries(['content.js', 'core.js', 'popup.js', 'vault.js', 'kdf.js'].map((f) => [f, existsSync(`${dir}/${f}`) ? readFileSync(`${dir}/${f}`).length : null]));
const content = sizes['content.js'];
const checks = {
  zipMaxBytes: { limit: 3 * 1024 * 1024, value: pkg?.zip.bytes ?? null },
  contentScriptMaxBytes: { limit: 100 * 1024, value: content },
};
const contentText = existsSync(`${dir}/content.js`) ? readFileSync(`${dir}/content.js`, 'utf8') : '';
const forbidden = /argon2|hash-?wasm|WebAssembly|storage\.session|crypto\.subtle/i.test(contentText);
const res = Object.fromEntries(Object.entries(checks).map(([k, v]) => [k, { ...v, ok: v.value !== null && v.value <= v.limit }]));
const ok = Object.values(res).every((r) => r.ok) && !forbidden && pkg !== null;
const report = { generatedAtUtc: new Date().toISOString(), sizes, ...res, contentScriptHasKdfOrCrypto: forbidden, packageManifestPresent: pkg !== null, result: ok ? 'PASS' : 'FAIL' };
mkdirSync('artifacts/quality', { recursive: true });
writeFileSync('artifacts/quality/budgets.json', JSON.stringify(report, null, 2));
console.log(`budget: ${report.result} zip=${pkg?.zip.bytes ?? '?'} B (<=${checks.zipMaxBytes.limit}) content=${content} B (<=${checks.contentScriptMaxBytes.limit}) kdf/crypto-content=${forbidden}`);
process.exit(ok ? 0 : 1);
