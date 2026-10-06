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
// devam adimi: blok gercekten okunur ve bos degildir
const md = existsSync(join(dir, 'AKTIF_GOREV.md')) ? readFileSync(join(dir, 'AKTIF_GOREV.md'), 'utf8') : '';
const blk = md.match(/<!-- HANDOFF:BEGIN -->\s*```yaml\r?\n([\s\S]*?)```\s*<!-- HANDOFF:END -->/)?.[1] ?? '';
const field = (k) => blk.match(new RegExp(`^${k}: (.+)$`, 'm'))?.[1]?.trim();
const nextActions = [...(blk.match(/^next_actions:\r?\n((?:  - .+\r?\n?)+)/m)?.[1] ?? '').matchAll(/^  - (.+)$/gm)].map((m) => m[1]);
res.resume = { overall_state: field('overall_state'), current_work_package: field('current_work_package'), nextActions };
if (!res.resume.overall_state || nextActions.length === 0) res.errors.push('devam adimi (next_actions) okunamadi');
res.result = res.errors.length === 0 && res.zipSha256Matches ? 'PASS' : 'FAIL';
res.verifiedAtUtc = new Date().toISOString();
rmSync(dir, { recursive: true, force: true });
mkdirSync('artifacts/handoff', { recursive: true });
writeFileSync('artifacts/handoff/verify.json', JSON.stringify(res, null, 2));
console.log(`handoff:verify: ${res.result} dosya=${res.fileCount} uyusmayan=${res.mismatchedFiles} devam=${res.resume.current_work_package}/${res.resume.overall_state}${res.errors.length ? ` HATA: ${res.errors.join('; ')}` : ''}`);
process.exit(res.result === 'PASS' ? 0 : 1);
