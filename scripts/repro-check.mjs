// A009: ayni kilitli girdilerle iki temiz build'in icerik hash'leri ve deterministik ZIP eslesmeli.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildZip, contentManifest, sha256 } from './lib/pack.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'innova-repro-'));
const builds = [];
for (const n of ['a', 'b']) {
  const out = join(tmp, n, 'ext');
  const r = spawnSync(process.execPath, ['scripts/build.mjs'], { env: { ...process.env, INNOVA_OUT: out, INNOVA_METAFILE: join(tmp, n, 'meta.json') }, stdio: 'pipe', encoding: 'utf8' });
  if (r.status !== 0) {
    console.error(`repro: build ${n} basarisiz\n${r.stderr}`);
    rmSync(tmp, { recursive: true, force: true });
    process.exit(2);
  }
  const cm = contentManifest(out);
  const zip = buildZip(out, cm.files.map((f) => f.path));
  builds.push({ n, cm, zipSha: sha256(zip) });
}
const [a, b] = builds;
const diffs = [];
const mb = new Map(b.cm.files.map((f) => [f.path, f.sha256]));
for (const f of a.cm.files) if (mb.get(f.path) !== f.sha256) diffs.push(f.path);
for (const f of b.cm.files) if (!a.cm.files.some((x) => x.path === f.path)) diffs.push(f.path);
const report = {
  generatedAtUtc: new Date().toISOString(), node: process.version,
  contentSha256: [a.cm.contentSha256, b.cm.contentSha256], zipSha256: [a.zipSha, b.zipSha],
  fileCount: a.cm.files.length, differingFiles: diffs,
  result: diffs.length === 0 && a.cm.contentSha256 === b.cm.contentSha256 && a.zipSha === b.zipSha ? 'PASS' : 'FAIL',
};
mkdirSync('artifacts/package', { recursive: true });
writeFileSync('artifacts/package/repro.json', JSON.stringify(report, null, 2));
rmSync(tmp, { recursive: true, force: true });
console.log(`repro: ${report.result} icerik=${a.cm.contentSha256.slice(0, 16)} dosya=${a.cm.files.length}`);
process.exit(report.result === 'PASS' ? 0 : 1);
