// npm run sbom: CycloneDX 1.5 SBOM (runtime ve build zinciri ayri) + lisans denetimi. Kaynak: package-lock.json + node_modules.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { licenseVerdict } from './lib/scan-lib.mjs';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const meta = existsSync('artifacts/package/metafile.json') ? JSON.parse(readFileSync('artifacts/package/metafile.json', 'utf8')) : null;

// Runtime kume: root dependencies'in tam kapanisi; dagitilan pakete girenler metafile'dan da dogrulanir
const nodes = lock.packages;
const runtime = new Set();
const resolve = (from, name) => {
  // node_modules cozumleme: ic ice yoldan koke dogru
  let base = from;
  for (;;) {
    const k = `${base ? `${base}/` : ''}node_modules/${name}`;
    if (nodes[k]) return k;
    if (!base) return null;
    const i = base.lastIndexOf('/node_modules/');
    base = i === -1 ? '' : base.slice(0, i);
  }
};
const queue = Object.keys(nodes[''].dependencies ?? {}).map((n) => resolve('', n)).filter(Boolean);
while (queue.length) {
  const k = queue.pop();
  if (runtime.has(k)) continue;
  runtime.add(k);
  for (const dep of Object.keys(nodes[k].dependencies ?? {})) {
    const r = resolve(k, dep);
    if (r) queue.push(r);
  }
}

const comps = [];
const problems = [];
const exceptions = [];
// Derleme zinciri istisnasi: zayif copyleft (MPL-2.0) dosya duzeyindedir, pakete GIRMEZ (metafile ile dogrulanir). Runtime icin gecerli degildir.
const BUILD_ONLY_OK = new Set(['MPL-2.0']);
for (const [key, n] of Object.entries(nodes)) {
  if (key === '') continue;
  const name = key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
  let lic = n.license;
  if (!lic && existsSync(`${key}/package.json`)) lic = JSON.parse(readFileSync(`${key}/package.json`, 'utf8')).license;
  const group = runtime.has(key) ? 'runtime' : 'build';
  const verdict = licenseVerdict(lic);
  if (!verdict.ok) {
    if (group === 'build' && BUILD_ONLY_OK.has(lic)) exceptions.push({ name, version: n.version, license: lic, scope: 'build-only (test/derleme zinciri; dagitilan pakete girmez)' });
    else problems.push({ name, version: n.version, license: lic ?? null, reason: verdict.reason });
  }
  const hashes = [];
  if (typeof n.integrity === 'string' && n.integrity.startsWith('sha512-')) hashes.push({ alg: 'SHA-512', content: Buffer.from(n.integrity.slice(7), 'base64').toString('hex') });
  comps.push({
    type: 'library', 'bom-ref': `pkg:npm/${encodeURIComponent(name)}@${n.version}`, name, version: n.version,
    purl: `pkg:npm/${name.startsWith('@') ? name.replace('@', '%40') : name}@${n.version}`,
    scope: group === 'runtime' ? 'required' : 'excluded',
    licenses: lic ? [{ expression: lic }] : [],
    ...(hashes.length ? { hashes } : {}),
    externalReferences: n.resolved ? [{ type: 'distribution', url: n.resolved }] : [],
    properties: [{ name: 'innova:group', value: group }, { name: 'innova:dev', value: String(!!n.dev) }],
  });
}
comps.sort((a, b) => (a.purl < b.purl ? -1 : 1));

// Dagitilan pakete gercekten girenler (esbuild metafile): hepsi SBOM runtime'inda olmali
const bundled = new Set();
if (meta) {
  for (const i of meta.inputs) {
    const m = /^node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(i);
    if (m) bundled.add(m[1]);
  }
}
const missing = [...bundled].filter((b) => !comps.some((c) => c.name === b && c.properties[0].value === 'runtime'));
const sbom = {
  bomFormat: 'CycloneDX', specVersion: '1.5', version: 1,
  metadata: {
    component: { type: 'application', name: pkg.name, version: pkg.version, licenses: [{ expression: 'LicenseRef-Innova-Internal' }] },
    tools: [{ vendor: 'innova', name: 'scripts/sbom.mjs', version: '1' }],
    properties: [
      { name: 'innova:note', value: 'Zaman damgasi bilerek yok: ayni kilit dosyasindan ayni SBOM uretilir.' },
      { name: 'innova:bundledRuntimePackages', value: [...bundled].sort().join(',') || '(metafile yok)' },
    ],
  },
  components: comps,
};
mkdirSync('artifacts/sbom', { recursive: true });
writeFileSync('artifacts/sbom/sbom.cdx.json', JSON.stringify(sbom, null, 2));
const report = {
  generatedAtUtc: new Date().toISOString(), lockfileVersion: lock.lockfileVersion,
  counts: { total: comps.length, runtime: comps.filter((c) => c.properties[0].value === 'runtime').length, build: comps.filter((c) => c.properties[0].value === 'build').length },
  bundledRuntimePackages: [...bundled].sort(), bundledMissingFromSbom: missing, licenseProblems: problems, buildOnlyLicenseExceptions: exceptions,
  result: problems.length === 0 && missing.length === 0 && meta ? 'PASS' : 'FAIL',
  note: meta ? undefined : 'artifacts/package/metafile.json yok: once npm run build',
};
writeFileSync('artifacts/sbom/licenses.json', JSON.stringify(report, null, 2));
console.log(`sbom: ${report.result} bilesen=${comps.length} runtime=${report.counts.runtime} dagitilan=${[...bundled].join(',')} lisans-sorunu=${problems.length}`);
for (const p of problems) console.error(`lisans: ${p.name}@${p.version} -> ${p.reason}`);
process.exit(report.result === 'PASS' ? 0 : 1);
