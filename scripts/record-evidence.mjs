// Kullanim: node scripts/record-evidence.mjs <Axxx> <PASS|FAIL|ERROR|NOT_RUN|STALE|BLOCKED_EXTERNAL> "<komut>" <exitCode|null> <artifactPath> ["not"]
// Kanit dosyasi gercekten var olmali; kaynak parmak izi git'in izledigi/izlenmeyen (ignore harici) kaynaklardan hesaplanir.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const [id, result, command, exit, artifactPath, notes] = process.argv.slice(2);
if (!id || !result || !command || !artifactPath) {
  console.error('eksik arguman');
  process.exit(2);
}
if (!existsSync(artifactPath)) {
  console.error(`kanit dosyasi yok: ${artifactPath}`);
  process.exit(2);
}
const sha = (b) => createHash('sha256').update(b).digest('hex');
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', 'src', 'tests', 'scripts', 'package.json', 'package-lock.json', 'tsconfig.json'], { encoding: 'utf8' })
  .split('\n').filter(Boolean).sort();
const sourceSha256 = sha(files.map((f) => `${f}\0${sha(readFileSync(f))}`).join('\n'));

const idx = 'artifacts/evidence/index.json';
const records = existsSync(idx) ? JSON.parse(readFileSync(idx, 'utf8')) : [];
const rec = {
  id, result, command, exitCode: exit === 'null' ? null : Number(exit), sourceSha256,
  artifactPath, artifactSha256: sha(readFileSync(artifactPath)), recordedAtUtc: new Date().toISOString(),
  ...(notes ? { notes } : {}),
};
const i = records.findIndex((r) => r.id === id);
if (i >= 0) records[i] = rec; else records.push(rec);
records.sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(idx, JSON.stringify(records, null, 2) + '\n');
console.log(`${id} ${result} kaydedildi`);
