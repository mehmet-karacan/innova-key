// artifacts/evidence/index.json kayitlarini schema.json ile ve dosya hash'leriyle karsilastirir.
// F14/PROD-048/049: fail-closed — eksik indeks ve bos [] indeks nonzero verir; PASS sayilmaz.
// INNOVA_EVIDENCE_INDEX / INNOVA_EVIDENCE_SCHEMA env'leri test/denetimde yonlendirme icin (varsayilan sabit repo path).
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const idx = process.env.INNOVA_EVIDENCE_INDEX ?? 'artifacts/evidence/index.json';
if (!existsSync(idx)) {
  console.error(`evidence: ${idx} henuz yok (NOT_RUN); bu bir release gate gecisi degil`);
  process.exit(1);
}
const schema = JSON.parse(readFileSync(process.env.INNOVA_EVIDENCE_SCHEMA ?? 'artifacts/evidence/schema.json', 'utf8'));
const records = JSON.parse(readFileSync(idx, 'utf8'));
if (!Array.isArray(records)) {
  console.error('evidence: index.json dizi degil (malformed)');
  process.exit(1);
}
if (records.length === 0) {
  console.error('evidence: index bos [] — hic kanit kaydi yok; release gate gecisi degil');
  process.exit(1);
}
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
