// npm run catalogs: Eski (arşiv) görevden A001-A160, aktif görevden PROD-001-PROD-080
// maddelerini surumlu JSON kataloglari olarak cikarir: spec/acceptance-v1.json ve spec/acceptance-prod.json.
// Kataloglar kaynaktan uretilir; elle duzenlenmez. ID/degisiklik kontrolu deterministiktir.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const sha = (b) => createHash('sha256').update(b).digest('hex');
const V1_FILE = 'docs/archive/AKTIF_GOREV_V1.md';
const PROD_FILE = 'AKTIF_GOREV.md';

if (!existsSync(V1_FILE)) { console.error('eksik: ' + V1_FILE); process.exit(2); }
if (!existsSync(PROD_FILE)) { console.error('eksik: ' + PROD_FILE); process.exit(2); }

const v1md = readFileSync(V1_FILE, 'utf8');
const prodMd = readFileSync(PROD_FILE, 'utf8');

const v1 = [];
for (const line of v1md.split(/\r?\n/)) {
  const m = /^\| (A\d{3}) \| ([^|]+) \| ([^|]+) \|\s*$/.exec(line);
  if (m && !v1.some((c) => c.id === m[1])) v1.push({ id: m[1], title: m[2].trim(), criterion: m[3].trim() });
}
if (v1.length !== 160) { console.error(`v1 katalog 160 madde olmali, bulunan: ${v1.length}`); process.exit(2); }

const EXTERNAL_GATE = new Set(['PROD-069', 'PROD-070', 'PROD-071', 'PROD-074', 'PROD-075']);
const prod = [];
for (const line of prodMd.split(/\r?\n/)) {
  const m = /^\| (PROD-\d{3}) \| (P\d{2}) \| ([^|]+) \| ([^|]+) \|\s*$/.exec(line);
  if (m && !prod.some((c) => c.id === m[1])) prod.push({ id: m[1], workPackage: m[2], title: m[3].trim(), criterion: m[4].trim() });
}
if (prod.length !== 80) { console.error(`prod katalog 80 madde olmali, bulunan: ${prod.length}`); process.exit(2); }

const item = (i, extra = {}) => ({
  id: i.id, title: i.title, criterion: i.criterion,
  workPackage: i.workPackage ?? null, required: true,
  externalApproval: i.id ? EXTERNAL_GATE.has(i.id) : false,
  supersededBy: null, clarifiedBy: null, ...extra,
});

const v1Out = {
  schemaVersion: 1, catalogId: 'acceptance-v1', sourceTaskId: 'INNOVA-ANAHTAR-V1-20261005',
  sourceFile: V1_FILE, sourceSha256: sha(readFileSync(V1_FILE)), count: v1.length,
  items: v1.map((i) => item(i)),
};
const prodOut = {
  schemaVersion: 1, catalogId: 'acceptance-prod', sourceTaskId: 'INNOVA-KEY-PROD-20261010-R1',
  sourceFile: PROD_FILE, sourceSha256: sha(readFileSync(PROD_FILE)), count: prod.length,
  items: prod.map((i) => item(i)),
};

mkdirSync('spec', { recursive: true });
writeFileSync('spec/acceptance-v1.json', JSON.stringify(v1Out, null, 2) + '\n');
writeFileSync('spec/acceptance-prod.json', JSON.stringify(prodOut, null, 2) + '\n');
console.log(`catalogs: v1=${v1Out.count} (sha ${v1Out.sourceSha256.slice(0, 12)}…), prod=${prodOut.count} (sha ${prodOut.sourceSha256.slice(0, 12)}…)`);
