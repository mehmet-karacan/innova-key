// npm run handoff:verify: devir paketini TEMIZ bir dizinde bagimsiz aracla (tar) acar; dosya hash'lerini manifestle, kanit kayitlarini artefakt hash'leriyle,
// devir blogunu kendi dogrulayicisiyla kontrol eder ve devam adimini (current_work_package/next_actions) okur. Yeni baglam bu ciktiyla tahminsiz devam eder.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { sha256 } from './lib/pack.mjs';

const TAR = process.platform === 'win32' ? join(process.env['SystemRoot'] ?? 'C:/Windows', 'System32', 'tar.exe') : 'tar'; // GNU tar ZIP acamaz
const zip = resolve('artifacts/handoff/innova-key-handoff.zip');
const pack = JSON.parse(readFileSync('artifacts/handoff/pack.json', 'utf8'));
const zipBuf = readFileSync(zip);
const res = { zipSha256Matches: sha256(zipBuf) === pack.zipSha256, errors: [] };
const dir = mkdtempSync(join(tmpdir(), 'innova-handoff-'));
const x = spawnSync(TAR, ['-xf', zip, '-C', dir], { encoding: 'utf8' });
if (x.status !== 0) res.errors.push(`acma basarisiz: ${x.stderr}`);
const man = existsSync(join(dir, 'MANIFEST.handoff.json')) ? JSON.parse(readFileSync(join(dir, 'MANIFEST.handoff.json'), 'utf8')) : null;
if (!man) res.errors.push('manifest yok');
let bad = 0;
if (man) {
  for (const f of man.files) {
    const p = join(dir, f.path);
    if (!existsSync(p) || sha256(readFileSync(p)) !== f.sha256) bad++;
  }
  res.fileCount = man.files.length;
  res.mismatchedFiles = bad;
  const tree = sha256(man.files.map((e) => `${e.path}\0${e.sha256}\n`).join(''));
  res.treeSha256Matches = tree === man.treeSha256 && tree === pack.treeSha256;
  if (bad) res.errors.push(`${bad} dosya hash'i manifestle uyusmuyor`);
  if (!res.treeSha256Matches) res.errors.push('agac hash\'i eslesmiyor');
  // sir kontrolu: paket token/anahtar dosyasi icermemeli
  if (man.files.some((f) => /github-token|\.pem$|\.key$|\.pfx$|\.env/i.test(f.path))) res.errors.push('pakette gizli dosya adi var');
}
const run = (script) => spawnSync(process.execPath, [script], { cwd: dir, encoding: 'utf8' });
const hv = run('scripts/validate-handoff.mjs');
const ev = run('scripts/validate-evidence.mjs');
res.handoffValidator = { exit: hv.status, out: (hv.stdout + hv.stderr).trim().slice(0, 200) };
res.evidenceValidator = { exit: ev.status, out: (ev.stdout + ev.stderr).trim().slice(0, 200) };
if (hv.status !== 0) res.errors.push('devir blogu dogrulayicisi basarisiz');
if (ev.status !== 0) res.errors.push('kanit dogrulayicisi basarisiz');
// devam adimi: tek guncel durum AI/STATE.json'dir (PROD gorev §8); V1 devir blogu arşivde kalir
const stPath = join(dir, 'AI', 'STATE.json');
let st = null;
if (existsSync(stPath)) { try { st = JSON.parse(readFileSync(stPath, 'utf8')); } catch { st = null; } }
if (!st) res.errors.push('devam adimi (AI/STATE.json) okunamadi');
else {
  res.resume = { overall_state: st.releaseStatus, current_work_package: st.nextAction?.workPackage ?? null, nextActions: [st.nextAction?.action ?? ''] };
  if (!res.resume.overall_state || !res.resume.current_work_package || !res.resume.nextActions[0]) res.errors.push('devam adimi (next_actions) okunamadi');
}
res.result = res.errors.length === 0 && res.zipSha256Matches ? 'PASS' : 'FAIL';
res.verifiedAtUtc = new Date().toISOString();
rmSync(dir, { recursive: true, force: true });
mkdirSync('artifacts/handoff', { recursive: true });
writeFileSync('artifacts/handoff/verify.json', JSON.stringify(res, null, 2));
console.log(`handoff:verify: ${res.result} dosya=${res.fileCount} uyusmayan=${res.mismatchedFiles} devam=${res.resume.current_work_package}/${res.resume.overall_state}${res.errors.length ? ` HATA: ${res.errors.join('; ')}` : ''}`);
process.exit(res.result === 'PASS' ? 0 : 1);
