import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// INNOVA_OUT: tekrarlanabilirlik kontrolu icin ayri cikti dizini; varsayilan dist/extension.
const out = process.env['INNOVA_OUT'] ?? 'dist/extension';
const meta = process.env['INNOVA_METAFILE'] ?? 'artifacts/package/metafile.json';
if (!process.env['INNOVA_OUT']) rmSync('dist', { recursive: true, force: true });
else rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const result = await build({
  entryPoints: {
    core: 'src/core/worker.ts',
    popup: 'src/ui/popup.ts',
    vault: 'src/ui/vault.ts',
    kdf: 'src/workers/kdf.ts',
    content: 'src/content/content.ts',
  },
  outdir: out,
  bundle: true,
  format: 'esm',
  target: 'chrome120',
  legalComments: 'none',
  logLevel: 'info',
  metafile: true,
  // Kapsam derlemesi (yalniz INNOVA_SOURCEMAP=1; dagitilan pakete HICBIR ZAMAN girmez): kaynak haritasi kapsami kaynak dosyalara eslemek icindir
  ...(process.env['INNOVA_SOURCEMAP'] ? { sourcemap: 'external', sourcesContent: false } : {}),
});
mkdirSync(dirname(meta), { recursive: true });
// Girdi yollari goreli ve sirali: ayni kaynaktan ayni metafile (SBOM'un "dagitilan bilesen" kaniti)
const inputs = Object.keys(result.metafile.inputs).sort();
const outputs = Object.fromEntries(Object.entries(result.metafile.outputs).map(([k, v]) => [k.replace(/^.*[\\/]/, ''), { bytes: v.bytes, inputs: Object.keys(v.inputs).sort() }]));
writeFileSync(meta, JSON.stringify({ inputs, outputs }, null, 2));

for (const f of ['popup.html', 'vault.html', 'ui.css']) cpSync(`src/ui/${f}`, `${out}/${f}`);
cpSync('src/assets', `${out}/assets`, { recursive: true, filter: (p) => !p.endsWith('.md') });
cpSync('policies/managed-schema.json', `${out}/managed-schema.json`);
// F15/PROD-065: lisans bildirimi build asset'i olarak gercekten paketlenir (yalniz SBOM raporu sayilmaz)
cpSync('src/THIRD_PARTY_NOTICES.md', `${out}/THIRD_PARTY_NOTICES.md`);
const manifest = JSON.parse(readFileSync('src/manifest/manifest.json', 'utf8'));
writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
console.log('build: OK ->', out);
