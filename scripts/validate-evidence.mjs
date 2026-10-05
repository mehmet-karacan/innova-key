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
for (const r of records) {
  for (const k of schema.required) if (!(k in r)) errors.push(`${r.id ?? '?'}: ${k} eksik`);
  if (r.result === 'PASS') {
    if (!existsSync(r.artifactPath)) errors.push(`${r.id}: kanit dosyasi yok`);
    else if (createHash('sha256').update(readFileSync(r.artifactPath)).digest('hex') !== r.artifactSha256) errors.push(`${r.id}: hash uyusmuyor`);
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`evidence: ${records.length} kayit OK`);
