// A145: kullanilan kutuphane ve test vektorlerinin surum / butunluk / lisans izi. Tam kaynak audit'i DEGILDIR; ne yapildigi acikca yazilir.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

const lib = (name) => {
  const n = lock.packages[`node_modules/${name}`];
  const meta = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
  return { name, version: n.version, integrity: n.integrity, resolved: n.resolved, license: meta.license ?? null, declaredExact: (pkg.dependencies?.[name] ?? pkg.devDependencies?.[name]) === n.version };
};

const report = {
  generatedAtUtc: new Date().toISOString(),
  runtimeLibraries: Object.keys(pkg.dependencies ?? {}).map(lib),
  buildAndTestLibraries: Object.keys(pkg.devDependencies ?? {}).map(lib),
  testVectors: [
    { id: 'REF-KDF-01/02, REF-AEAD-01, REF-FORMAT-01', source: 'AKTIF_GOREV.md Ek A (bagimsiz kutuphane ciktilariyla uretilmis sentetik girdiler)', specSha256: sha('AKTIF_GOREV.md'), testFile: 'tests/unit/reference.test.ts', testFileSha256: sha('tests/unit/reference.test.ts') },
    { id: 'AEAD capraz denetim ve negatif vektorler', source: `OpenSSL (node:crypto) ${process.versions.openssl}; node ${process.version}`, testFile: 'tests/unit/aead-independent.test.ts', testFileSha256: sha('tests/unit/aead-independent.test.ts'), note: 'Wycheproof corpus\'u indirilmedi (indirme izni gerekir); bu nedenle "Wycheproof kosuldu" iddiasi yapilmaz.' },
  ],
  limits: [
    'Kutuphane surum/butunluk/lisans kaydi package-lock.json (sha512 integrity) ve node_modules/<paket>/package.json uzerindendir.',
    'hash-wasm kaynak commit denetimi YAPILMADI; dokuman incelemesi ve bagimsiz referans vektorleriyle (REF-KDF-01/02) davranis dogrulamasi yapildi. Tam kaynak audit\'i denmez.',
    'Yazilim bilesenlerinin dogrulugu kanitlanmis degildir; saglanan kanit test sonuclaridir.',
  ],
};
mkdirSync('artifacts/provenance', { recursive: true });
writeFileSync('artifacts/provenance/provenance.json', JSON.stringify(report, null, 2));
const bad = [...report.runtimeLibraries, ...report.buildAndTestLibraries].filter((l) => !l.integrity || !l.license || !l.declaredExact);
console.log(`provenance: ${bad.length === 0 ? 'PASS' : 'FAIL'} runtime=${report.runtimeLibraries.length} build=${report.buildAndTestLibraries.length}${bad.length ? ` eksik=${bad.map((b) => b.name).join(',')}` : ''}`);
process.exit(bad.length === 0 ? 0 : 1);
