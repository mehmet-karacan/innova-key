// npm run test:browser-acceptance: gercek (kurulu) Chrome ve Edge uzerinde tum e2e dogrulamalarini TEK ZINCIRDE sirayla kosar.
// Cakisan surecler sonuclari bozar; bu betik tek zincirdir. Eksik tarayici varsa o tarayici NOT_RUN olur (sahte PASS yok).
// Kullanim: node scripts/run-e2e.mjs [chrome] [msedge] [--coverage] [--only w05,w07]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const argv = process.argv.slice(2);
const coverage = argv.includes('--coverage');
const onlyArg = argv.find((a) => a.startsWith('--only='))?.slice(7);
const channels = argv.filter((a) => !a.startsWith('--'));
const targets = channels.length ? channels : ['chrome', 'msedge'];
const MAX_ATTEMPTS = Math.max(1, Number(process.env['INNOVA_E2E_ATTEMPTS'] ?? 2));
const SPIKES = [
  ['w01', 150], ['w02', 150], ['w03', 295], ['w04', 200], ['w05', 500], ['w06', 500], ['w07', 300], ['w08', 450], ['w09a', 300], ['w09b', 590], ['w09c', 400], ['w09d', 300], ['w09e', 300], ['w10', 590], ['w11', 590], ['w12', 400],
].filter(([s]) => !onlyArg || onlyArg.split(',').includes(s));
const OUT = process.env['INNOVA_EVIDENCE_DIR'] ?? 'artifacts/evidence';
mkdirSync(OUT, { recursive: true });

if (coverage) {
  rmSync('artifacts/coverage-raw', { recursive: true, force: true });
  mkdirSync('artifacts/coverage-raw', { recursive: true });
  const b = spawnSync(process.execPath, ['scripts/build.mjs'], { env: { ...process.env, INNOVA_OUT: 'dist/coverage-ext', INNOVA_SOURCEMAP: '1', INNOVA_METAFILE: 'artifacts/package/metafile-cov.json' }, encoding: 'utf8' });
  if (b.status !== 0) {
    console.error('kapsam build basarisiz');
    process.exit(2);
  }
}

const summary = { startedAtUtc: new Date().toISOString(), node: process.version, coverage, browsers: {} };
for (const channel of targets) {
  const n = channel === 'msedge' ? 'edge' : 'chrome';
  let version = null;
  try {
    const br = await chromium.launch({ channel, headless: false });
    version = br.version();
    await br.close();
  } catch (e) {
    summary.browsers[channel] = { result: 'NOT_RUN', reason: `tarayici baslatilamadi: ${String(e.message).split('\n')[0]}` };
    console.log(`${channel}: NOT_RUN (${summary.browsers[channel].reason})`);
    continue;
  }
  const major = version.split('.')[0];
  const results = {};
  for (const [spike, tmo] of SPIKES) {
    const file = `${OUT}/${spike}-${n}-${major}.json`;
    const env = { ...process.env };
    const args = ['--import', './tests/e2e/lib/locale-hook.mjs', `tests/e2e/${spike}-spike.mjs`, channel];
    if (coverage) {
      env['INNOVA_COVERAGE_DIR'] = 'artifacts/coverage-raw';
      env['INNOVA_EXT_DIR'] = 'dist/coverage-ext';
      args.splice(2, 0, '--import', './tests/e2e/lib/coverage-hook.mjs'); // yerel hook'tan sonra: kapsam kancasi sarmalanmis baslatmayi sarar
    }
    // Sinirli ve SEFFAF yeniden deneme: pencere odagi/makine yuku gibi ortam kaynakli kararsizliklar icin en cok MAX_ATTEMPTS deneme.
    // Ilk denemenin ciktisi "<dosya>.attemptN.json" olarak saklanir ve rapordaki "attempts" alaninda gorunur; her denemede dusen test FAIL kalir.
    const attempts = [];
    let r = null;
    let parsed = null;
    let passed = false;
    const legacy = spike === 'w01' || spike === 'w02';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !passed; attempt++) {
      r = spawnSync(process.execPath, args, { env, encoding: 'utf8', timeout: tmo * 1000, maxBuffer: 64 * 1024 * 1024 });
      parsed = null;
      try { parsed = JSON.parse(r.stdout); } catch { /* bozuk cikti */ }
      // w03+ : { checks, allPassed }. w01/w02 eski cikti bicimindedir (allPassed yok): cikis kodu 0, 'error' alani yok ve allExpected/allPassed false degilse PASS
      passed = r.status === 0 && parsed !== null && !parsed.error && (legacy ? parsed.allExpected !== false : parsed.allPassed === true);
      attempts.push({ attempt, result: passed ? 'PASS' : parsed ? 'FAIL' : 'ERROR' });
      if (!passed && attempt < MAX_ATTEMPTS) {
        writeFileSync(file.replace(/\.json$/, `.attempt${attempt}.json`), r.stdout ?? '');
        console.log(`${channel} ${spike}: ${attempts.at(-1).result} (${attempt}. deneme; yeniden denenecek)`);
      }
    }
    writeFileSync(file, r.stdout ?? '');
    const checks = parsed ? Object.keys(parsed.checks ?? {}).length : 0;
    results[spike] = { exit: r.status, signal: r.signal, file, checks, legacyFormat: legacy || undefined, allPassed: passed, result: passed ? 'PASS' : parsed ? 'FAIL' : 'ERROR', ...(attempts.length > 1 ? { attempts } : {}) };
    console.log(`${channel} ${spike}: ${results[spike].result} (${checks} kontrol${attempts.length > 1 ? `, ${attempts.length}. denemede` : ''})`);
  }
  // --only ile kismi kosu: onceki ozetin diger sonuclariyla birlestirilir
  const prev = onlyArg && existsSync(`${OUT}/run-summary.json`) ? JSON.parse(readFileSync(`${OUT}/run-summary.json`, 'utf8')).browsers?.[channel]?.results ?? {} : {};
  const merged = { ...prev, ...results };
  summary.browsers[channel] = { version, results: merged, result: Object.values(merged).every((x) => x.result === 'PASS') ? 'PASS' : 'FAIL' };
}
// INNOVA_MERGE_SUMMARY=1: ayni zincirin onceki tarayici ozetini koru (accept-package iki tarayiciyi ardisik cagirir)
if (process.env['INNOVA_MERGE_SUMMARY'] === '1' && existsSync(`${OUT}/run-summary.json`)) {
  const prevSum = JSON.parse(readFileSync(`${OUT}/run-summary.json`, 'utf8'));
  for (const [k, v] of Object.entries(prevSum.browsers ?? {})) if (!summary.browsers[k]) summary.browsers[k] = v;
}
summary.finishedAtUtc = new Date().toISOString();
writeFileSync(`${OUT}/run-summary.json`, JSON.stringify(summary, null, 2));
const ok = Object.values(summary.browsers).length > 0 && Object.values(summary.browsers).every((b) => b.result === 'PASS');
console.log(`test:browser-acceptance: ${ok ? 'PASS' : 'FAIL/NOT_RUN'}`);
if (coverage && existsSync('artifacts/coverage-raw')) console.log('ham kapsam: artifacts/coverage-raw (birlestirme: npm run coverage:combined)');
process.exit(ok ? 0 : 1);
