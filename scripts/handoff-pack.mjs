// npm run handoff:pack: kaynak-devir paketi (deterministik ZIP) + manifest. Paket git'in izledigi/izlenmeyen (ignore harici) dosyalari icerir;
// node_modules, dist, token dosyasi ve gizli bilgiler ASLA girmez. Dogrulama: npm run handoff:verify (temiz dizinde acar, hash'leri ve dogrulayicilari kosar).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { buildZip, sha256 } from './lib/pack.mjs';

const OUT = 'artifacts/handoff';
mkdirSync(OUT, { recursive: true });
const all = execFileSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter(Boolean);
const FORBIDDEN = /(^|\/)(node_modules|dist|\.vitest)\/|github-token|\.env|\.pem$|\.key$|\.pfx$/i;
const files = all.filter((f) => !FORBIDDEN.test(f) && !f.startsWith('artifacts/handoff/') && !f.startsWith('artifacts/coverage-raw/') && !f.startsWith('artifacts/coverage-unit/')).sort();
if (all.some((f) => /github-token/i.test(f))) {
  console.error('HATA: token dosyasi izlenen dosyalar arasinda');
  process.exit(2);
}
// Paket icinde dosya icerigi dogrudan calisma agacindan okunur (CRLF/LF donusumu yok)
const entries = files.map((p) => ({ path: p, sha256: sha256(readFileSync(p)), bytes: readFileSync(p).length }));
const treeSha256 = sha256(entries.map((e) => `${e.path}\0${e.sha256}\n`).join(''));
const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const manifest = { schema: 1, product: 'innova-anahtar', gitHead: head, fileCount: entries.length, treeSha256, files: entries };
writeFileSync('MANIFEST.handoff.json', JSON.stringify(manifest, null, 2));
const zip = buildZip('.', [...files, 'MANIFEST.handoff.json'].sort());
writeFileSync(`${OUT}/innova-key-handoff.zip`, zip);
rmSync('MANIFEST.handoff.json', { force: true }); // gecici: yalniz paketin icinde kalir
const rep = { zipFile: 'innova-key-handoff.zip', zipBytes: zip.length, zipSha256: sha256(zip), treeSha256, fileCount: entries.length, gitHead: head, note: 'Paket, ayni agac ve ayni git HEAD icin deterministiktir (zaman damgasi yok). MANIFEST.handoff.json paketin icindedir.' };
writeFileSync(`${OUT}/pack.json`, JSON.stringify(rep, null, 2));
console.log(`handoff:pack: OK ${rep.fileCount} dosya zip=${rep.zipSha256.slice(0, 16)} agac=${rep.treeSha256.slice(0, 16)}`);
