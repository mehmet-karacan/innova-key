// artifacts/evidence/index.json kayitlarini schema.json ile ve dosya hash'leriyle karsilastirir.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const idx = 'artifacts/evidence/index.json';
if (!existsSync(idx)) {
  console.log('evidence: index.json henuz yok (NOT_RUN); PASS sayilmaz');
  process.exit(0);
}
const schema = JSON.parse(readFileSync('artifacts/evidence/schema.json', 'utf8'));
const records = JSON.parse(readFileSync(idx, 'utf8'));
const errors = [];
const seen = new Set();

for (const r of records) {
  const tag = r.id ?? '?';
  if (seen.has(r.id)) errors.push(`${tag}: yinelenen kayit`);
  seen.add(r.id);
  for (const k of schema.required) if (!(k in r)) errors.push(`${tag}: ${k} eksik`);
  for (const k of Object.keys(r)) if (!(k in schema.properties)) errors.push(`${tag}: bilinmeyen alan ${k}`);
  for (const [k, p] of Object.entries(schema.properties)) {
    if (!(k in r)) continue;
    if (p.pattern && !new RegExp(p.pattern).test(String(r[k]))) errors.push(`${tag}: ${k} desene uymuyor`);
    if (p.enum && !p.enum.includes(r[k])) errors.push(`${tag}: ${k} gecersiz deger`);
  }
  if (r.result === 'PASS') {
    if (r.exitCode !== 0) errors.push(`${tag}: PASS icin exitCode 0 olmali`);
    if (!existsSync(r.artifactPath)) errors.push(`${tag}: kanit dosyasi yok`);
    else if (createHash('sha256').update(readFileSync(r.artifactPath)).digest('hex') !== r.artifactSha256) {
      errors.push(`${tag}: kanit hash'i uyusmuyor`);
    }
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
const count = (s) => records.filter((r) => r.result === s).length;
console.log(`evidence: ${records.length} kayit OK (PASS=${count('PASS')}, NOT_RUN=${count('NOT_RUN')})`);
