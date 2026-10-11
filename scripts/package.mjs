// npm run package: dist/extension -> deterministik ZIP + icerik manifesti + SHA-256. Imzasiz paket "imzali" diye sunulmaz.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildZip, contentManifest, readZipEntries, sha256 } from './lib/pack.mjs';

const dir = process.env['INNOVA_OUT'] ?? 'dist/extension';
const outDir = process.env['INNOVA_PKG_DIR'] ?? 'artifacts/package';
const zipDir = process.env['INNOVA_ZIP_DIR'] ?? 'dist';
const manifest = JSON.parse(readFileSync(`${dir}/manifest.json`, 'utf8'));
const cm = contentManifest(dir);

// Uretim paketinde bulunmamasi gerekenler (A146): kaynak harita, test, fixture, ozel anahtar, ortam dosyasi
// ISTISNA: THIRD_PARTY_NOTICES.md lisans bildirimidir; dagitim yukumlulugu olarak pakete girer (F15/PROD-065).
const FORBIDDEN = [/\.map$/, /(^|\/)tests?\//, /fixture/i, /\.pem$/, /\.key$/, /\.pfx$/, /\.env/, /(^|\/)node_modules\//, /\.ts$/, /probe\d*\.(js|html)$/, /^(?!THIRD_PARTY_NOTICES\.md$).*\.md$/];
const bad = cm.files.filter((f) => FORBIDDEN.some((re) => re.test(f.path)));
if (bad.length) {
  console.error('package: paket icinde yasakli dosya:', bad.map((b) => b.path).join(', '));
  process.exit(1);
}

const zip = buildZip(dir, cm.files.map((f) => f.path));
const zipName = `innova-anahtar-${manifest.version}.zip`;
mkdirSync(zipDir, { recursive: true });
mkdirSync(outDir, { recursive: true });
writeFileSync(`${zipDir}/${zipName}`, zip);

// ZIP'i geri okuyup manifestle birebir esle (yalnizca yazdigimiz degil, okunabilir arsiv)
const back = readZipEntries(zip);
const same = back.length === cm.files.length && back.every((b, i) => b.path === cm.files[i].path && b.sha256 === cm.files[i].sha256);
if (!same) {
  console.error('package: ZIP icerigi manifestle eslesmiyor');
  process.exit(1);
}
const report = {
  name: manifest.name, version: manifest.version, manifestVersion: manifest.manifest_version,
  zip: { file: zipName, bytes: zip.length, sha256: sha256(zip) },
  content: { sha256: cm.contentSha256, totalBytes: cm.totalBytes, fileCount: cm.files.length },
  files: cm.files,
  signing: 'UNSIGNED', note: 'Paket imzasizdir; yayin/imza yetkisi bu depoda yoktur.',
  zipDeterminism: 'sabit DOS zamani (1980-01-01), sirali girisler, ekstra alan yok; ayni Node/zlib surumunde baytlari ayni. Farkli zlib surumleri sikistirilmis baytlari degistirebilir: karsilastirma icerik hash\'i (ZIP ici dosya hash\'leri) uzerinden de yapilir.',
};
writeFileSync(`${outDir}/manifest.json`, JSON.stringify(report, null, 2));
writeFileSync(`${outDir}/SHA256SUMS`, `${report.zip.sha256}  ${zipName}\n${report.content.sha256}  content (${cm.files.length} dosya)\n`);
console.log(`package: OK ${zipName} ${zip.length} bayt zip=${report.zip.sha256.slice(0, 16)} icerik=${report.content.sha256.slice(0, 16)}`);
