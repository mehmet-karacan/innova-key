// npm run security:scan: (1) SAST kurallari (dist + src), (2) bagimlilik acigi (npm audit), (3) sir taramasi (git'e giren dosyalar + paket).
// Arac yok/zaman asimi/bozuk cikti/ag hatasi => ERROR veya NOT_RUN; hicbiri "0 acik" veya PASS degildir (A008).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { classifyAudit, SECRET_PATTERNS, TEST_MARKER_PATTERNS } from './lib/scan-lib.mjs';
import { listFiles } from './lib/pack.mjs';

const results = {};
const started = new Date().toISOString();

// ---- 1) SAST: uretim paketi (dist/extension/*.js) ----
const DIST = process.env['INNOVA_OUT'] ?? 'dist/extension';
const SAST = [
  ['eval', /\beval\s*\(/],
  ['new-function', /new\s+Function\s*\(/],
  ['network-fetch', /\bfetch\s*\(/],
  ['xhr', /XMLHttpRequest/],
  ['websocket', /new\s+WebSocket\s*\(/],
  ['beacon', /sendBeacon\s*\(/],
  ['event-source', /new\s+EventSource\s*\(/],
  ['import-scripts', /\bimportScripts\s*\(/],
  ['remote-import', /\bimport\s*\(\s*["'`]https?:/],
  ['inner-html', /\.innerHTML\s*=|\.outerHTML\s*=|insertAdjacentHTML\s*\(/],
  ['document-write', /document\.write\s*\(/],
  ['remote-url-literal', /https?:\/\/(?!www\.w3\.org|[a-z0-9.-]*\.?ornek\.com\.tr|\*\.innova\.com\.tr)[a-z0-9.-]+\.[a-z]{2,}/i],
  ['debugger', /\bdebugger\b/],
];
if (!existsSync(DIST)) {
  results.sast = { result: 'NOT_RUN', reason: `${DIST} yok: once npm run build` };
} else {
  const hits = [];
  for (const f of listFiles(DIST).filter((p) => p.endsWith('.js'))) {
    const t = readFileSync(`${DIST}/${f}`, 'utf8');
    for (const [rule, re] of SAST) if (re.test(t)) hits.push({ file: f, rule });
  }
  results.sast = { result: hits.length ? 'FAIL' : 'PASS', filesScanned: listFiles(DIST).filter((p) => p.endsWith('.js')).length, rules: SAST.map((r) => r[0]), findings: hits };
}

// ---- 2) bagimlilik acigi ----
const audit = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', shell: process.platform === 'win32', timeout: 120_000 });
const cls = classifyAudit(audit.stdout ?? '', { error: audit.error, signal: audit.signal, timedOut: audit.error?.code === 'ETIMEDOUT' });
results.dependencyAudit = { ...cls, tool: 'npm audit', npmVersion: spawnSync('npm', ['-v'], { encoding: 'utf8', shell: process.platform === 'win32' }).stdout.trim(), note: 'Kaynak: npm kayit defteri tavsiye veritabani; tarih = taramanin yapildigi an (generatedAtUtc).' };

// ---- 3) sir taramasi: yalniz git'e giren dosyalar (token dosyasi git'te degildir ve taranmaz/yazdirilmaz) ----
const ls = spawnSync('git', ['ls-files'], { encoding: 'utf8' });
if (ls.status !== 0) {
  results.secrets = { result: 'ERROR', reason: 'git ls-files basarisiz' };
} else {
  const files = ls.stdout.split('\n').filter(Boolean).filter((p) => !/^(package-lock\.json|artifacts\/evidence\/.*\.(png)|src\/assets\/.*\.svg)$/.test(p) && !/\.(png|zip|wasm)$/.test(p));
  const found = [];
  const tracked = new Set(ls.stdout.split('\n'));
  for (const f of files) {
    if (!existsSync(f)) continue;
    let t;
    try {
      t = readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    for (const [name, re] of SECRET_PATTERNS) if (re.test(t)) found.push({ file: f, pattern: name });
  }
  const tokenTracked = tracked.has('github-token.txt');
  // Paketin kendisinde de (dist) aranir
  if (existsSync(DIST)) for (const f of listFiles(DIST).filter((p) => /\.(js|json|html|css)$/.test(p))) {
    const t = readFileSync(`${DIST}/${f}`, 'utf8');
    for (const [name, re] of SECRET_PATTERNS) if (re.test(t)) found.push({ file: `dist/${f}`, pattern: name });
  }
  results.secrets = { result: found.length || tokenTracked ? 'FAIL' : 'PASS', filesScanned: files.length, patterns: SECRET_PATTERNS.map((p) => p[0]), findings: found, tokenFileTracked: tokenTracked };
}

// ---- 4) kanit/artefakt sizintisi: test isaretcileri (sentetik sirlar) kanit dosyalarinda gorunmemeli ----
{
  const dir = process.env['INNOVA_ARTIFACTS_DIR'] ?? 'artifacts';
  if (!existsSync(dir)) {
    results.evidenceLeak = { result: 'NOT_RUN', reason: `${dir} yok` };
  } else {
    const hits = [];
    let scanned = 0;
    for (const f of listFiles(dir).filter((p) => /\.(json|txt|log|md)$/.test(p) && !p.startsWith('coverage-raw/') && !p.startsWith('coverage/'))) {
      scanned++;
      const t = readFileSync(`${dir}/${f}`, 'utf8');
      for (const [name, re] of TEST_MARKER_PATTERNS) if (re.test(t)) hits.push({ file: f, pattern: name });
    }
    results.evidenceLeak = { result: hits.length ? 'FAIL' : 'PASS', filesScanned: scanned, patterns: TEST_MARKER_PATTERNS.map((p) => p[0]), findings: hits };
  }
}

const overall = Object.values(results).some((r) => r.result === 'FAIL') ? 'FAIL'
  : Object.values(results).some((r) => r.result === 'ERROR') ? 'ERROR'
    : Object.values(results).some((r) => r.result === 'NOT_RUN') ? 'NOT_RUN' : 'PASS';
mkdirSync('artifacts/security', { recursive: true });
writeFileSync('artifacts/security/scan.json', JSON.stringify({ generatedAtUtc: started, node: process.version, overall, results }, null, 2));
for (const [k, v] of Object.entries(results)) console.log(`security:scan ${k}: ${v.result}${v.reason ? ` (${v.reason})` : ''}`);
console.log(`security:scan toplam: ${overall}`);
process.exit(overall === 'PASS' ? 0 : 1);
