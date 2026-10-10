// npm run verify: otomatik muhendislik kapilari (tarayici disi) + kanit/sema dogrulamasi. Dis kapilar (yonetilen cihaz, bagimsiz inceleme, yayin) AYRI kalir.
// --browser: gercek Chrome/Edge e2e zincirini de kosar (uzun surer). Her sonuc kaynak agaci hash'ine baglanir; farkli kaynakta eski sonuc STALE sayilir.
// --check: sonuclari yeniden kosmadan, artifacts/verify/summary.json'in guncel kaynakla eslesip eslesmedigini soyler.
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const flag = (f) => process.argv.includes(f);
const sourceHash = () => {
  const ls = spawnSync('git', ['ls-files', '-co', '--exclude-standard'], { encoding: 'utf8' });
  if (ls.status !== 0) return null;
  const h = createHash('sha256');
  for (const f of ls.stdout.split('\n').filter(Boolean).filter((p) => !p.startsWith('artifacts/') && p !== 'AKTIF_GOREV.md').sort()) {
    if (!existsSync(f)) continue;
    h.update(f).update('\0').update(readFileSync(f)).update('\0');
  }
  return h.digest('hex');
};

if (flag('--check')) {
  const s = existsSync('artifacts/verify/summary.json') ? JSON.parse(readFileSync('artifacts/verify/summary.json', 'utf8')) : null;
  const now = sourceHash();
  const state = !s ? 'NOT_RUN' : s.sourceSha256 === now ? s.result : 'STALE';
  console.log(`verify --check: ${state}`);
  process.exit(state === 'PASS' ? 0 : 1);
}

const run = (name, cmd, args, opts = {}) => {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: process.platform === 'win32', timeout: opts.timeout ?? 600_000, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, ...(opts.env ?? {}) } });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().split('\n').slice(-3).join(' | ').slice(0, 300);
  const result = r.error ? 'ERROR' : r.status === 0 ? 'PASS' : 'FAIL';
  console.log(`${result.padEnd(5)} ${name} (${Math.round((Date.now() - t0) / 1000)} sn)${result === 'PASS' ? '' : ` -> ${out}`}`);
  return { name, result, seconds: Math.round((Date.now() - t0) / 1000), tail: out };
};

const src = sourceHash();
const steps = [];
steps.push(run('typecheck', 'npm', ['run', 'typecheck', '--silent']));
steps.push(run('lint', 'npm', ['run', 'lint', '--silent']));
steps.push(run('test:unit (kapsam)', 'npm', ['run', 'test:unit', '--silent']));
steps.push(run('build', 'npm', ['run', 'build', '--silent']));
steps.push(run('repro (A009)', 'npm', ['run', 'repro', '--silent']));
steps.push(run('package', 'npm', ['run', 'package', '--silent']));
steps.push(run('budget (A147)', 'npm', ['run', 'budget', '--silent']));
steps.push(run('sbom (A010)', 'npm', ['run', 'sbom', '--silent']));
steps.push(run('provenance (A145)', 'npm', ['run', 'provenance', '--silent']));
steps.push(run('security:scan (A008)', 'npm', ['run', 'security:scan', '--silent']));
if (!flag('--skip-mutation')) steps.push(run('mutation (A143)', 'npm', ['run', 'mutation', '--silent'], { timeout: 1_800_000 }));
if (flag('--reuse-browser')) {
  // Tarayici e2e zinciri uzun surer; son tam kosunun sonucu (artifacts/evidence/run-summary.json) KOSULMADAN OZETLENIR ve acikca "reused" isaretlenir.
  // F14/PROD-051: o kosunun kaynak hash'i GUNCEL kaynakla dogrulanir; farkliysa STALE (PASS uretmez, release gate'i geciremez).
  const rs = existsSync('artifacts/evidence/run-summary.json') ? JSON.parse(readFileSync('artifacts/evidence/run-summary.json', 'utf8')) : null;
  const srcNow = existsSync('artifacts/evidence/run-summary.sourceSha256') ? readFileSync('artifacts/evidence/run-summary.sourceSha256', 'utf8').trim() : rs?.sourceSha256 ?? null;
  const sourceMatch = !!srcNow && srcNow === src;
  const browsersOk = !!rs && Object.keys(rs.browsers ?? {}).length > 0 && Object.values(rs.browsers).every((x) => x.result === 'PASS');
  const state = !rs ? 'FAIL' : !browsersOk ? 'FAIL' : sourceMatch ? 'PASS' : 'STALE';
  console.log(`${state.padEnd(5)} test:browser-acceptance (reused: ${rs?.finishedAtUtc ?? 'kayit yok'}${sourceMatch ? '' : '; kaynak hash uymuyor -> STALE'})`);
  steps.push({ name: 'test:browser-acceptance (reused)', result: state === 'PASS' ? 'PASS' : 'FAIL', reused: true, stale: state === 'STALE', seconds: 0, tail: rs ? `run-summary finishedAtUtc=${rs.finishedAtUtc}; sourceMatch=${sourceMatch}` : 'run-summary yok' });
}
if (flag('--browser')) {
  steps.push(run('test:browser-acceptance', 'npm', ['run', 'test:browser-acceptance', '--silent'], { timeout: 7_200_000 }));
  steps.push(run('browser kapsam toplama', 'node', ['scripts/run-e2e.mjs', 'chrome', '--coverage'], { timeout: 7_200_000, env: { INNOVA_EVIDENCE_DIR: 'artifacts/coverage/e2e-runs' } }));
}
steps.push(run('coverage:combined (A144)', 'npm', ['run', 'coverage:combined', '--silent']));
// evidence:validate BILEREK burada degil: kanit kayitlari bu betigin yeniden urettigi artefaktlarin (tarama, SBOM, butce) hash'ini icerir;
// dogru sira: verify -> kanit kaydi (scripts/record-evidence.mjs) -> npm run evidence:validate.
steps.push(run('handoff:validate', 'npm', ['run', 'handoff:validate', '--silent']));

const result = steps.every((s) => s.result === 'PASS') ? 'PASS' : 'FAIL';
mkdirSync('artifacts/verify', { recursive: true });
writeFileSync('artifacts/verify/summary.json', JSON.stringify({
  generatedAtUtc: new Date().toISOString(), node: process.version, sourceSha256: src, includesBrowser: flag('--browser'), reusedBrowserResults: flag('--reuse-browser'), result, steps,
  externalGates: 'Ayri kalir (verify bunlari PASS yapmaz): yonetilen Chrome/Edge cihaz, bagimsiz guvenlik incelemesi, yayin/imza yetkisi.',
}, null, 2));
console.log(`verify: ${result}${flag('--browser') ? '' : ' (tarayici e2e dahil degil: --browser)'}`);
process.exit(result === 'PASS' ? 0 : 1);
