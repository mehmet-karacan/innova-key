// npm run acceptance:matrix: surumlu JSON kataloglari (spec/acceptance-v1.json A001-A160,
// spec/acceptance-prod.json PROD-001-PROD-080) ile artifacts/evidence/index.json karsilastirilir; kapilar hesaplanir.
// Aktif gorev metni degisecek olsa bile kataloglar spec/ uzerinden sabit kalir. Cikti: artifacts/acceptance.json ve docs/ACCEPTANCE-MATRIX.md.
// Eksik/stale/NOT_RUN/BLOCKED sessizce PASS sayilmaz. Katalog dosyasi yok/bozuk/sayi farksa nonzero exit.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const V1_FILE = 'spec/acceptance-v1.json';
const PROD_FILE = 'spec/acceptance-prod.json';
for (const f of [V1_FILE, PROD_FILE]) {
  if (!existsSync(f)) { console.error(`eksik katalog: ${f}`); process.exit(2); }
}
const v1 = JSON.parse(readFileSync(V1_FILE, 'utf8'));
const prod = JSON.parse(readFileSync(PROD_FILE, 'utf8'));
if (v1.catalogId !== 'acceptance-v1' || v1.items.length !== 160) { console.error('acceptance-v1.json gecersiz (160 madde beklenir)'); process.exit(2); }
if (prod.catalogId !== 'acceptance-prod' || prod.items.length !== 80) { console.error('acceptance-prod.json gecersiz (80 madde beklenir)'); process.exit(2); }

const legacy = v1.items.map((i) => ({ id: i.id, title: i.title, criterion: i.criterion, workPackage: null, catalog: 'v1' }));
const prodRows = prod.items.map((i) => ({ id: i.id, title: i.title, criterion: i.criterion, workPackage: i.workPackage, catalog: 'prod' }));
const catalog = [...legacy, ...prodRows];
const ids = new Set(catalog.map((c) => c.id));
if (ids.size !== catalog.length) { console.error('kataloglarda tekrar ID var'); process.exit(2); }

const idx = existsSync('artifacts/evidence/index.json') ? JSON.parse(readFileSync('artifacts/evidence/index.json', 'utf8')) : [];
const byId = new Map(idx.map((r) => [r.id, r]));

// Kaynak parmak izi: kanit kaydedici ile ayni formul (src, tests, scripts, spec, package*.json, tsconfig.json)
const sha = (b) => createHash('sha256').update(b).digest('hex');
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', 'src', 'tests', 'scripts', 'spec', 'package.json', 'package-lock.json', 'tsconfig.json'], { encoding: 'utf8' }).split('\n').filter(Boolean).sort();
const missing = files.filter((f) => !existsSync(f));
if (missing.length) { console.error('kaynak parmak izi alinamadi (eksik dosya): ' + missing.join(', ')); process.exit(2); }
const sourceNow = sha(files.map((f) => `${f}\0${sha(readFileSync(f))}`).join('\n'));

const rowFor = (c) => {
  const r = byId.get(c.id);
  if (!r) return { ...c, result: 'NOT_RUN', evidence: null, note: 'kayit yok' };
  const stale = r.result === 'PASS' && r.sourceSha256 !== sourceNow;
  return { ...c, result: stale ? 'STALE' : r.result, evidence: r.artifactPath, command: r.command, recordedAtUtc: r.recordedAtUtc, note: r.notes ?? '' };
};
const rows = catalog.map(rowFor);
const num = (id) => Number(id.slice(1));
const inRanges = (id, ranges) => ranges.some(([a, b]) => num(id) >= a && num(id) <= b);
const gate = (name, filter, definition) => {
  const items = rows.filter(filter);
  const bad = items.filter((r) => r.result !== 'PASS');
  return { [name]: { definition, total: items.length, pass: items.length - bad.length, notPass: bad.map((r) => `${r.id}:${r.result}`), passed: bad.length === 0 } }[name];
};
const isProd = (r) => r.catalog === 'prod';
const gates = {
  'G-ENGINEERING': gate('G-ENGINEERING', (r) => !isProd(r) && (inRanges(r.id, [[1, 150], [158, 159]])), 'v1 A001-A150 + A158-A159'),
  'G-BROWSER': gate('G-BROWSER', (r) => !isProd(r) && inRanges(r.id, [[151, 152], [155, 156]]), 'v1 A151-A152, A155-A156'),
  'G-RELEASE': gate('G-RELEASE', (r) => !isProd(r) && inRanges(r.id, [[153, 154], [157, 157]]), 'v1 A153-A154, A157'),
  'G-PROD': gate('G-PROD', isProd, 'PROD-001-PROD-080 (tum)'),
  'G-DELIVERY': gate('G-DELIVERY', () => true, 'v1 A001-A160 + PROD-001-PROD-080'),
};
const count = (k) => rows.filter((r) => r.result === k).length;
const summary = { PASS: count('PASS'), FAIL: count('FAIL'), ERROR: count('ERROR'), NOT_RUN: count('NOT_RUN'), STALE: count('STALE'), BLOCKED_EXTERNAL: count('BLOCKED_EXTERNAL'), total: rows.length };
const overall = gates['G-DELIVERY'].passed ? 'DONE'
  : gates['G-RELEASE'].passed && gates['G-ENGINEERING'].passed && gates['G-BROWSER'].passed && gates['G-PROD'].passed ? 'RELEASE_CANDIDATE'
  : rows.some((r) => r.result === 'BLOCKED_EXTERNAL') ? 'BLOCKED_EXTERNAL' : 'IN_PROGRESS';
const out = { generatedAtUtc: new Date().toISOString(), sourceSha256: sourceNow, catalogV1Sha256: v1.sourceSha256, catalogProdSha256: prod.sourceSha256, summary, gates, overall, rows };
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/acceptance.json', JSON.stringify(out, null, 2));

const esc = (t) => String(t).replaceAll('|', '\\|').replaceAll('\n', ' ');
const lines = [
  '# Nihai kabul matrisi', '',
  `Üretici: \`npm run acceptance:matrix\` (kaynak: \`spec/acceptance-v1.json\` 160 + \`spec/acceptance-prod.json\` 80 + \`artifacts/evidence/index.json\`). Kaynak parmak izi: \`${sourceNow.slice(0, 16)}…\``, '',
  `**Özet:** PASS ${summary.PASS} · NOT_RUN ${summary.NOT_RUN} · BLOCKED_EXTERNAL ${summary.BLOCKED_EXTERNAL} · STALE ${summary.STALE} · FAIL ${summary.FAIL} · ERROR ${summary.ERROR} (toplam ${summary.total})`, '',
  '| Kapı | Kapsam | Sonuç | PASS olmayanlar |', '|---|---|---|---|',
  ...Object.entries(gates).map(([k, g]) => `| ${k} | ${g.definition} | ${g.passed ? 'GEÇTİ' : 'GEÇMEDİ'} (${g.pass}/${g.total}) | ${g.notPass.join(', ').slice(0, 300) || '—'} |`), '',
  `**Genel durum:** \`${overall}\``, '',
  '| ID | Paket | Madde | Sonuç | Kanıt | Not |', '|---|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.id} | ${r.workPackage ?? '—'} | ${esc(r.title)} | ${r.result} | ${r.evidence ? `\`${r.evidence}\`` : '—'} | ${esc(r.note).slice(0, 220)} |`), '',
];
writeFileSync('docs/ACCEPTANCE-MATRIX.md', lines.join('\n'));
console.log(`acceptance: ${JSON.stringify(summary)} genel=${overall}`);
for (const [k, g] of Object.entries(gates)) console.log(`  ${k}: ${g.passed ? 'GECTI' : 'GECMEDI'} ${g.pass}/${g.total}`);
