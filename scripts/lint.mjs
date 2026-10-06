// npm run lint: tehlikeli API kurallari (src) ve test butunlugu kurallari (tests). Disaridan arac gerektirmez.
// Cikis kodu 0 degilse bulgu vardir. Istisnalar ALLOW listesinde, gerekceyle ve dar kapsamla tutulur.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd();
const walk = (dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};
const rel = (p) => relative(root, p).replaceAll('\\', '/');
const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`])\/\/.*$/gm, '$1');

/** [kural adi, regex, aciklama] -- src/** icin */
const SRC_RULES = [
  ['no-eval', /\beval\s*\(/, 'eval yasak (CSP de engeller)'],
  ['no-new-function', /\bnew\s+Function\s*\(/, 'new Function yasak'],
  ['no-inner-html', /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(/, 'kullanici verisiyle HTML enjeksiyonu yasak; createElement/textContent kullanin'],
  ['no-document-write', /document\.write\s*\(/, 'document.write yasak'],
  ['no-string-timer', /\bset(Timeout|Interval)\s*\(\s*['"`]/, 'dize ile zamanlayici yasak'],
  ['no-network', /\bfetch\s*\(|XMLHttpRequest|new\s+WebSocket\s*\(|sendBeacon\s*\(|new\s+EventSource\s*\(/, 'ag cagrisi yasak: eklenti telemetri/uzak istek yapmaz (A140)'],
  ['no-import-scripts', /\bimportScripts\s*\(/, 'uzaktan/dinamik betik yasak'],
  ['no-remote-import', /\bimport\s*\(\s*['"`]https?:/, 'uzak modul yasak'],
  ['no-web-storage', /\b(localStorage|sessionStorage)\b/, 'localStorage/sessionStorage gizli veri icin yasak'],
  ['no-console', /\bconsole\.(log|debug|info|warn|error|trace|dir)\s*\(/, 'uretim kodunda console yok: sizinti riski (A141)'],
  ['no-math-random', /\bMath\.random\s*\(/, 'guvenlik rastgeleligi icin crypto.getRandomValues kullanin'],
  ['no-polling', /\bsetInterval\s*\(|periodInMinutes|chrome\.runtime\.connect\s*\(/, 'surekli polling/keepalive yasak: yalniz tek seferlik alarm (A149)'],
  ['no-debugger', /\bdebugger\b/, 'debugger yasak'],
  ['no-mv2-exec', /chrome\.tabs\.executeScript\s*\(/, 'MV2 API yasak'],
  ['no-main-world', /world\s*:\s*['"]MAIN['"]/, 'MAIN world betigi yasak'],
  ['no-eval-like-wasm', /WebAssembly\.(instantiateStreaming|compileStreaming)\s*\(/, 'uzaktan WASM yasak'],
];
/** Dar, gerekceli istisnalar: [dosya, kural] */
const ALLOW = new Set([
  // hash-wasm yalniz kdf worker'ina girer; src icinde dogrudan kullanim yok
]);

/** tests/** icin */
const TEST_RULES = [
  ['no-skip', /\b(it|test|describe)\.(skip|todo)\b|\bx(it|describe)\s*\(/, 'gereken testi skip ile saklamak yasak'],
  ['no-only', /\b(it|test|describe)\.only\b/, '.only yasak'],
  ['no-expect-true', /expect\(\s*true\s*\)\.toBe\(\s*true\s*\)|expect\(\s*1\s*\)\.toBe\(\s*1\s*\)/, 'anlamsiz assertion'],
  ['no-self-compare', /expect\(\s*([A-Za-z_$][\w$.]*)\s*\)\.(toBe|toEqual)\(\s*\1\s*\)/, 'kendisiyle karsilastirma'],
];

const findings = [];
const add = (file, line, rule, msg) => findings.push({ file, line, rule, msg });

for (const f of walk(join(root, 'src')).filter((p) => /\.(ts|mjs|js)$/.test(p))) {
  const text = strip(readFileSync(f, 'utf8'));
  const lines = text.split('\n');
  for (const [rule, re, msg] of SRC_RULES) {
    if (ALLOW.has(`${rel(f)}:${rule}`)) continue;
    lines.forEach((l, i) => { if (re.test(l)) add(rel(f), i + 1, rule, msg); });
  }
}

let testCount = 0;
for (const f of walk(join(root, 'tests')).filter((p) => /\.test\.ts$/.test(p))) {
  const raw = readFileSync(f, 'utf8');
  const text = strip(raw);
  const lines = text.split('\n');
  for (const [rule, re, msg] of TEST_RULES) lines.forEach((l, i) => { if (re.test(l)) add(rel(f), i + 1, rule, msg); });
  // assertionsiz test: her it(...) govdesi en az bir expect/assert/toThrow icermeli (kaba, sezgisel)
  const re = /\b(?:it|test)(?:\.each\([^)]*\))?\s*\(\s*(['"`])((?:(?!\1)[^\n])*)\1\s*,\s*(?:async\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*(\{)?/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    testCount++;
    // Gövde: sonraki test baslangicina (veya describe/dosya sonuna) kadar; suslu parantez sayimi regex sabitlerinde yaniltir
    const rest = text.slice(re.lastIndex);
    const next = rest.search(/\n\s*(?:it|test)(?:\.each\([^)]*\))?\s*\(\s*['"`]|\n\s*describe\s*\(/);
    const body = next === -1 ? rest : rest.slice(0, next);
    const own = text.slice(text.lastIndexOf('\n', m.index) + 1, text.indexOf('\n', m.index)); // tek satirlik it.each(...) testleri
    if (!/\bexpect\b|\bassert\b|expectTypeOf|\.rejects|\.toThrow/.test(body + own)) add(rel(f), text.slice(0, m.index).split('\n').length, 'no-assertionless-test', `assertionsiz test: ${m[2].slice(0, 60)}`);
  }
}

mkdirSync('artifacts/quality', { recursive: true });
const report = { tool: 'scripts/lint.mjs', generatedAtUtc: new Date().toISOString(), srcRules: SRC_RULES.map((r) => r[0]), testRules: [...TEST_RULES.map((r) => r[0]), 'no-assertionless-test'], testsScanned: testCount, findings, result: findings.length === 0 ? 'PASS' : 'FAIL' };
writeFileSync('artifacts/quality/lint.json', JSON.stringify(report, null, 2));
for (const f of findings) console.error(`${f.file}:${f.line} [${f.rule}] ${f.msg}`);
console.log(`lint: ${report.result} (${findings.length} bulgu, ${testCount} test tarandi)`);
process.exit(findings.length === 0 ? 0 : 1);

