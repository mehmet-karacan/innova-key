// npm run acceptance:matrix: AKTIF_GOREV.md katalogu (A001-A160) ile artifacts/evidence/index.json karsilastirilir; kapilar hesaplanir.
// Cikti: artifacts/acceptance.json ve docs/ACCEPTANCE-MATRIX.md. Eksik/stale/NOT_RUN/BLOCKED sessizce PASS sayilmaz.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const md = readFileSync('AKTIF_GOREV.md', 'utf8');
const catalog = [];
for (const line of md.split(/\r?\n/)) {
  const m = /^\| (A\d{3}) \| ([^|]+) \| (.+) \|\s*$/.exec(line);
  if (m && !catalog.some((c) => c.id === m[1])) catalog.push({ id: m[1], title: m[2].trim(), criterion: m[3].trim() });
}
if (catalog.length !== 160) {
  console.error(`katalog 160 madde olmali, bulunan: ${catalog.length}`);
  process.exit(2);
}
const idx = existsSync('artifacts/evidence/index.json') ? JSON.parse(readFileSync('artifacts/evidence/index.json', 'utf8')) : [];
const byId = new Map(idx.map((r) => [r.id, r]));

// Kaynak parmak izi: kanit kaydedici ile ayni formul (src, tests, scripts, package*.json, tsconfig.json)
const sha = (b) => createHash('sha256').update(b).digest('hex');
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--', 'src', 'tests', 'scripts', 'package.json', 'package-lock.json', 'tsconfig.json'], { encoding: 'utf8' }).split('\n').filter(Boolean).sort();
const sourceNow = sha(files.map((f) => `${f}\0${sha(readFileSync(f))}`).join('\n'));

const rows = catalog.map((c) => {
  const r = byId.get(c.id);
  if (!r) return { ...c, result: 'NOT_RUN', evidence: null, note: 'kayit yok' };
  const stale = r.result === 'PASS' && r.sourceSha256 !== sourceNow;
  return { ...c, result: stale ? 'STALE' : r.result, evidence: r.artifactPath, command: r.command, recordedAtUtc: r.recordedAtUtc, note: r.notes ?? '' };
});
const num = (id) => Number(id.slice(1));
const inRanges = (id, ranges) => ranges.some(([a, b]) => num(id) >= a && num(id) <= b);
const gate = (ranges) => {
  const items = rows.filter((r) => inRanges(r.id, ranges));
  const bad = items.filter((r) => r.result !== 'PASS');
  return { total: items.length, pass: items.length - bad.length, notPass: bad.map((r) => `${r.id}:${r.result}`), passed: bad.length === 0 };
};
const gates = {
  'G-ENGINEERING': { definition: 'A001-A150 + A158-A159', ...gate([[1, 150], [158, 159]]) },
  'G-BROWSER': { definition: 'A151-A152, A155-A156', ...gate([[151, 152], [155, 156]]) },
  'G-RELEASE': { definition: 'A153-A154, A157 (+ onceki kapilar)', ...gate([[153, 154], [157, 157]]) },
  'G-DELIVERY': { definition: 'A160 + tum katalog', ...gate([[1, 160]]) },
};
const count = (k) => rows.filter((r) => r.result === k).length;
const summary = { PASS: count('PASS'), FAIL: count('FAIL'), ERROR: count('ERROR'), NOT_RUN: count('NOT_RUN'), STALE: count('STALE'), BLOCKED_EXTERNAL: count('BLOCKED_EXTERNAL') };
const overall = gates['G-DELIVERY'].passed ? 'DONE' : gates['G-RELEASE'].passed && gates['G-ENGINEERING'].passed && gates['G-BROWSER'].passed ? 'RELEASE_READY'
  : gates['G-ENGINEERING'].passed ? 'ENGINEERING_COMPLETE' : rows.some((r) => r.result === 'BLOCKED_EXTERNAL') ? 'BLOCKED_EXTERNAL' : 'IN_PROGRESS';
const out = { generatedAtUtc: new Date().toISOString(), sourceSha256: sourceNow, summary, gates, overall, rows };
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/acceptance.json', JSON.stringify(out, null, 2));

const esc = (t) => String(t).replaceAll('|', '\\|').replaceAll('\n', ' ');
const lines = [
  '# Nihai kabul matrisi', '',
  `Üretici: \`npm run acceptance:matrix\` (kaynak: \`AKTIF_GOREV.md\` kataloğu + \`artifacts/evidence/index.json\`). Kaynak parmak izi: \`${sourceNow.slice(0, 16)}…\``, '',
  `**Özet:** PASS ${summary.PASS} · NOT_RUN ${summary.NOT_RUN} · BLOCKED_EXTERNAL ${summary.BLOCKED_EXTERNAL} · STALE ${summary.STALE} · FAIL ${summary.FAIL} · ERROR ${summary.ERROR} (toplam 160)`, '',
  '| Kapı | Kapsam | Sonuç | PASS olmayanlar |', '|---|---|---|---|',
  ...Object.entries(gates).map(([k, g]) => `| ${k} | ${g.definition} | ${g.passed ? 'GEÇTİ' : 'GEÇMEDİ'} (${g.pass}/${g.total}) | ${g.notPass.join(', ') || '—'} |`), '',
  `**Genel durum:** \`${overall}\``, '',
  '| ID | Madde | Sonuç | Kanıt | Not |', '|---|---|---|---|---|',
  ...rows.map((r) => `| ${r.id} | ${esc(r.title)} | ${r.result} | ${r.evidence ? `\`${r.evidence}\`` : '—'} | ${esc(r.note).slice(0, 220)} |`), '',
];
writeFileSync('docs/ACCEPTANCE-MATRIX.md', lines.join('\n'));
console.log(`acceptance: ${JSON.stringify(summary)} genel=${overall}`);
for (const [k, g] of Object.entries(gates)) console.log(`  ${k}: ${g.passed ? 'GECTI' : 'GECMEDI'} ${g.pass}/${g.total}${g.notPass.length ? ` (${g.notPass.join(' ')})` : ''}`);
