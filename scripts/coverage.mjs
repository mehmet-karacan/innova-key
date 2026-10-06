// Birlesik kapsam (A144): birim testler (vitest/v8, istanbul json) + gercek tarayici e2e (V8 precise coverage, kaynak haritasiyla).
// Satir ve dal kumeleri KAYNAK KONUMUNA gore birlestirilir: bir konum herhangi bir calistirmada yurutulduyse kapsanmis sayilir.
// Esikler: toplam >= %85 satir / %80 dal; kritik mantik >= %95 satir / %90 dal (AKTIF_GOREV.md 15.3).
// Calistirma: node scripts/coverage.mjs [--unit artifacts/coverage/coverage-final.json] [--raw artifacts/coverage-raw] [--map dist/coverage-ext]
import { mergeProcessCovs } from '@bcoe/v8-coverage';
import { convert } from 'ast-v8-to-istanbul';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseAstAsync } from 'vite';

const arg = (name, def) => { const i = process.argv.indexOf(name); return i === -1 ? def : process.argv[i + 1]; };
const unitFile = arg('--unit', 'artifacts/coverage-unit/coverage-final.json');
const rawDir = arg('--raw', 'artifacts/coverage-raw');
const mapDir = arg('--map', 'dist/coverage-ext');
const root = resolve('.');
// Kaynak haritali kapsam derlemesi `npm run build` tarafindan (dist/ silinir) yok edilmis olabilir: ayni kaynaktan, deterministik olarak yeniden uretilir.
// (Ham kapsam ofsetleri yalniz AYNI kaynaktan derlenmis paketle eslesir; kaynak degistiyse once kapsam e2e kosusu yenilenmelidir.)
if (!existsSync(`${mapDir}/core.js.map`)) {
  const b = spawnSync(process.execPath, ['scripts/build.mjs'], { env: { ...process.env, INNOVA_OUT: mapDir, INNOVA_SOURCEMAP: '1', INNOVA_METAFILE: 'artifacts/package/metafile-cov.json' }, encoding: 'utf8' });
  if (b.status !== 0) { console.error('kapsam derlemesi yeniden uretilemedi'); process.exit(2); }
  console.log(`kapsam derlemesi yeniden uretildi: ${mapDir}`);
}
const rel = (p) => relative(root, resolve(p)).replaceAll('\\', '/');

const TOTAL = { lines: 85, branches: 80 };
const CRITICAL_T = { lines: 95, branches: 90 };
/** Kritik mantik: matcher / guard / format / transaction / oturum / izin-politika karar kodu */
const CRITICAL = [
  'src/domain/matcher.ts', 'src/domain/url.ts', 'src/domain/policy.ts', 'src/domain/permissions.ts', 'src/domain/fill-rules.ts', 'src/domain/field-rules.ts', 'src/domain/capture-rules.ts',
  'src/core/session.ts', 'src/core/fill.ts', 'src/core/capture.ts', 'src/core/candidates.ts', 'src/core/transfer.ts', 'src/core/unlock.ts', 'src/core/site.ts',
  'src/vault/format.ts', 'src/vault/crypto.ts', 'src/vault/repository.ts', 'src/vault/service.ts', 'src/vault/schema.ts', 'src/vault/deviceState.ts', 'src/vault/trust.ts', 'src/vault/bytes.ts',
];
const inScope = (f) => f.startsWith('src/') && /\.ts$/.test(f) && f !== 'src/index.ts';

// file -> { lines: Map<line, covered>, branches: Map<key, covered> }
const files = new Map();
const slot = (f) => { if (!files.has(f)) files.set(f, { lines: new Map(), branches: new Map(), unit: false, e2e: false }); return files.get(f); };
const markLine = (f, line, hit) => { const m = slot(f).lines; m.set(line, (m.get(line) ?? false) || hit); };
const markBranch = (f, key, hit) => { const m = slot(f).branches; m.set(key, (m.get(key) ?? false) || hit); };

function addIstanbul(cov, source) {
  for (const [abs, fc] of Object.entries(cov)) {
    const f = rel(abs);
    if (!inScope(f)) continue;
    slot(f)[source] = true;
    // satir: her ifadenin baslangic satiri; bir satirda en az bir ifade yurutulduyse kapsanmis (istanbul/lcov kurali)
    for (const [id, loc] of Object.entries(fc.statementMap)) markLine(f, loc.start.line, fc.s[id] > 0);
    for (const [id, br] of Object.entries(fc.branchMap)) {
      br.locations.forEach((l, i) => markBranch(f, `${br.type}@${br.loc?.start?.line ?? l.start.line}:${br.loc?.start?.column ?? l.start.column}#${i}`, fc.b[id][i] > 0));
    }
  }
}

// ---- 1) birim kapsami ----
let unitCount = 0;
if (existsSync(unitFile)) {
  const unit = JSON.parse(readFileSync(unitFile, 'utf8'));
  addIstanbul(unit, 'unit');
  unitCount = Object.keys(unit).length;
}

// ---- 2) tarayici (e2e) kapsami ----
const bundles = new Map(); // url -> ScriptCoverage[]
let rawFiles = 0;
if (existsSync(rawDir)) {
  for (const f of readdirSync(rawDir).filter((n) => n.startsWith('raw-') && n.endsWith('.json'))) {
    rawFiles++;
    const r = JSON.parse(readFileSync(`${rawDir}/${f}`, 'utf8'));
    for (const scripts of [...r.pages, ...r.sw]) {
      for (const s of scripts) {
        if (!/^[a-z]+\.js$/.test(s.url)) continue;
        if (!bundles.has(s.url)) bundles.set(s.url, []);
        bundles.get(s.url).push({ scriptId: '0', url: s.url, functions: s.functions });
      }
    }
  }
}
const e2eBundles = [];
for (const [url, list] of bundles) {
  const codePath = `${mapDir}/${url}`;
  const mapPath = `${codePath}.map`;
  if (!existsSync(codePath) || !existsSync(mapPath)) continue;
  const merged = mergeProcessCovs(list.map((s) => ({ result: [s] })));
  const script = merged.result.find((s) => s.url === url) ?? merged.result[0];
  if (!script) continue;
  const code = readFileSync(codePath, 'utf8');
  const sm = JSON.parse(readFileSync(mapPath, 'utf8'));
  sm.sources = sm.sources.map((s) => (isAbsolute(s) ? s : resolve(dirname(resolve(mapDir, url)), s)));
  const ast = await parseAstAsync(code);
  const ist = await convert({ code, ast, sourceMap: sm, coverage: { url: pathToFileURL(resolve(codePath)).href, functions: script.functions } });
  addIstanbul(ist, 'e2e');
  e2eBundles.push({ bundle: url, runs: list.length });
}

// ---- 3) ozet ----
const pct = (c, t) => (t === 0 ? 100 : Math.round((c / t) * 10000) / 100);
const rows = [];
for (const [f, d] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const lt = d.lines.size;
  const lc = [...d.lines.values()].filter(Boolean).length;
  const bt = d.branches.size;
  const bc = [...d.branches.values()].filter(Boolean).length;
  rows.push({ file: f, lines: { covered: lc, total: lt, pct: pct(lc, lt) }, branches: { covered: bc, total: bt, pct: pct(bc, bt) }, sources: [d.unit && 'unit', d.e2e && 'e2e'].filter(Boolean),
    uncoveredLines: [...d.lines].filter(([, v]) => !v).map(([l]) => l).sort((a, b) => a - b), uncoveredBranches: [...d.branches].filter(([, v]) => !v).map(([k]) => k) });
}
// kaynak agacindaki, hic olcume girmeyen .ts dosyalari "0 satir" sayilir (gizli dislama yok)
const allSrc = [];
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = `${d}/${e.name}`; if (e.isDirectory()) walk(p); else allSrc.push(p); } };
walk('src');
const missing = allSrc.filter((p) => inScope(p) && !files.has(p));
const sum = (arr, k) => arr.reduce((a, r) => ({ covered: a.covered + r[k].covered, total: a.total + r[k].total }), { covered: 0, total: 0 });
const tl = sum(rows, 'lines');
const tb = sum(rows, 'branches');
const crit = rows.filter((r) => CRITICAL.includes(r.file));
const cl = sum(crit, 'lines');
const cb = sum(crit, 'branches');
const failCrit = crit.filter((r) => r.lines.pct < CRITICAL_T.lines || r.branches.pct < CRITICAL_T.branches).map((r) => `${r.file} ${r.lines.pct}/${r.branches.pct}`);
const report = {
  generatedAtUtc: new Date().toISOString(), node: process.version,
  inputs: { unitFiles: unitCount, rawRuns: rawFiles, e2eBundles, mapDir },
  thresholds: { total: TOTAL, critical: CRITICAL_T },
  total: { lines: { ...tl, pct: pct(tl.covered, tl.total) }, branches: { ...tb, pct: pct(tb.covered, tb.total) } },
  critical: { files: crit.length, lines: { ...cl, pct: pct(cl.covered, cl.total) }, branches: { ...cb, pct: pct(cb.covered, cb.total) }, below: failCrit },
  notMeasured: missing,
  files: rows,
};
report.result = report.total.lines.pct >= TOTAL.lines && report.total.branches.pct >= TOTAL.branches && report.critical.lines.pct >= CRITICAL_T.lines && report.critical.branches.pct >= CRITICAL_T.branches && failCrit.length === 0 && missing.length === 0 ? 'PASS' : 'FAIL';
mkdirSync('artifacts/coverage', { recursive: true });
writeFileSync('artifacts/coverage/combined.json', JSON.stringify(report, null, 2));
console.log(`kapsam: toplam satir ${report.total.lines.pct}% dal ${report.total.branches.pct}% | kritik satir ${report.critical.lines.pct}% dal ${report.critical.branches.pct}% | olculmeyen dosya ${missing.length} | ${report.result}`);
const uf = arg('--uncovered', null);
if (uf) { const r = rows.find((x) => x.file === uf); console.log(`${uf} kapsanmamis satirlar: ${r?.uncoveredLines.join(',')}`); console.log(`kapsanmamis dallar: ${r?.uncoveredBranches.slice(0, 80).join(' ')}`); }
if (process.argv.includes('--verbose')) for (const r of rows.sort((a, b) => a.lines.pct - b.lines.pct)) console.log(`${String(r.lines.pct).padStart(6)} ${String(r.branches.pct).padStart(6)}  ${r.file} [${r.sources.join('+')}]`);
if (missing.length) console.log('olculmeyen:', missing.join(', '));
process.exit(report.result === 'PASS' ? 0 : 1);
