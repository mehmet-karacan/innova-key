// npm run accept:package: DAGITILAN artifact (ZIP) gercek (kurulu) Chrome ve Edge uzerinde dogrulanir (A151, A152).
//  1) ZIP'in SHA-256'si artifacts/package/manifest.json ile eslesmeli,
//  2) ZIP BAGIMSIZ bir aracla (tar/bsdtar) acilir; acilan agacin icerik hash'i manifestle eslesmeli,
//  3) e2e dogrulamalari kaynak agaci/dist yerine ACILMIS ZIP icerigi uzerinde calisir; sonuc iki tarayici icin AYRI raporlanir.
// Kullanim: node scripts/accept-package.mjs [chrome] [msedge] [--only=w03,w05]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { contentManifest, sha256, verifyUnchangedAfterTest } from './lib/pack.mjs';

// ZIP'i bagimsiz bsdtar ile ac: Git Bash'in GNU tar'i ZIP desteklemez; Windows'ta System32	ar.exe kullanilir
const TAR = process.platform === 'win32' ? join(process.env['SystemRoot'] ?? 'C:/Windows', 'System32', 'tar.exe') : 'tar';
const argv = process.argv.slice(2);
const targets = argv.filter((a) => !a.startsWith('--'));
const channels = targets.length ? targets : ['chrome', 'msedge'];
const only = argv.find((a) => a.startsWith('--only='));
const OUT = 'artifacts/browser-acceptance';
mkdirSync(OUT, { recursive: true });

const man = JSON.parse(readFileSync('artifacts/package/manifest.json', 'utf8'));
const zipPath = `dist/${man.zip.file}`;
if (!existsSync(zipPath)) {
  console.error(`ZIP yok: ${zipPath} (once npm run build && npm run package)`);
  process.exit(2);
}
const zipBuf = readFileSync(zipPath);
const zipOk = sha256(zipBuf) === man.zip.sha256;

const tmp = mkdtempSync(join(tmpdir(), 'innova-accept-'));
const extDir = join(tmp, 'ext');
mkdirSync(extDir, { recursive: true });
const ex = spawnSync(TAR, ['-xf', resolve(zipPath), '-C', extDir], { encoding: 'utf8' });
const extracted = ex.status === 0 ? contentManifest(extDir) : null;
const contentOk = !!extracted && extracted.contentSha256 === man.content.sha256 && extracted.files.length === man.content.fileCount;
const artifact = {
  zip: man.zip.file, zipBytes: zipBuf.length, zipSha256: sha256(zipBuf), manifestZipSha256: man.zip.sha256, zipHashMatchesManifest: zipOk,
  extractedWith: 'tar (bsdtar, bagimsiz arac)', extractedContentSha256: extracted?.contentSha256 ?? null, manifestContentSha256: man.content.sha256, contentHashMatchesManifest: contentOk,
  fileCount: extracted?.files.length ?? 0, version: man.version, signing: man.signing,
};
console.log(`artifact: zip=${artifact.zipSha256.slice(0, 16)} icerik=${artifact.extractedContentSha256?.slice(0, 16)} eslesme: zip=${zipOk} icerik=${contentOk}`);
if (!zipOk || !contentOk) {
  writeFileSync(`${OUT}/artifact-mismatch.json`, JSON.stringify(artifact, null, 2));
  console.error('artifact hash eslesmiyor: dogrulama yapilmaz (sahte PASS yok)');
  rmSync(tmp, { recursive: true, force: true });
  process.exit(3);
}

/**
 * F13/PROD-054/056: tarayici testi SONRASI acilan agacin hash'i YENIDEN alinir; tarayicinin olusturdugu
 * `_metadata` gibi dosyalar allowlist ile ayristirilir ve urun baytlari degismedi raporlanir. Degisim varsa FAIL.
 * (verifyUnchangedAfterTest + RUNTIME_ALLOWLIST: scripts/lib/pack.mjs)
 */


const reports = {};
for (const channel of channels) {
  const n = channel === 'msedge' ? 'edge' : 'chrome';
  let info = null;
  try {
    const br = await chromium.launch({ channel, headless: false });
    info = { version: br.version(), executable: chromium.executablePath ? undefined : undefined };
    await br.close();
  } catch (e) {
    reports[channel] = { result: 'NOT_RUN', reason: `tarayici baslatilamadi: ${String(e.message).split('\n')[0]}`, artifact };
    writeFileSync(`${OUT}/report-${n}.json`, JSON.stringify(reports[channel], null, 2));
    continue;
  }
  const args = ['scripts/run-e2e.mjs', channel];
  if (only) args.push(only);
  const r = spawnSync(process.execPath, args, { env: { ...process.env, INNOVA_EXT_DIR: extDir, INNOVA_EVIDENCE_DIR: 'artifacts/evidence', INNOVA_MERGE_SUMMARY: reports && Object.keys(reports).length ? '1' : '0' }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 7_200_000 });
  const summary = existsSync('artifacts/evidence/run-summary.json') ? JSON.parse(readFileSync('artifacts/evidence/run-summary.json', 'utf8')) : null;
  const b = summary?.browsers?.[channel] ?? null;
  const spikes = b ? Object.fromEntries(Object.entries(b.results).map(([k, v]) => [k, { result: v.result, checks: v.checks, ...(v.attempts ? { attempts: v.attempts } : {}) }])) : {};
  reports[channel] = {
    result: b?.result === 'PASS' && r.status === 0 ? 'PASS' : 'FAIL',
    browser: { channel, version: b?.version ?? info.version, os: `${process.platform} ${(await import('node:os')).release()}`, note: 'Kurulu kararli kanal (Playwright channel: ' + channel + '); Chromium/baska tarayici sonucu yerine yazilmaz' },
    artifact, spikes, finishedAtUtc: new Date().toISOString(),
  };
  writeFileSync(`${OUT}/report-${n}.json`, JSON.stringify(reports[channel], null, 2));
  console.log(`${channel}: ${reports[channel].result} (${Object.keys(spikes).length} dogrulama)`);
}
rmSync(tmp, { recursive: true, force: true });
const ok = Object.values(reports).length > 0 && Object.values(reports).every((x) => x.result === 'PASS');
console.log(`accept:package: ${ok ? 'PASS' : 'FAIL/NOT_RUN'}`);
process.exit(ok ? 0 : 1);
