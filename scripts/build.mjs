import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const out = 'dist/extension';
rmSync('dist', { recursive: true, force: true });
mkdirSync(out, { recursive: true });

await build({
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
});
for (const f of ['popup.html', 'vault.html', 'ui.css']) cpSync(`src/ui/${f}`, `${out}/${f}`);
cpSync('src/assets', `${out}/assets`, { recursive: true, filter: (p) => !p.endsWith('.md') });
cpSync('policies/managed-schema.json', `${out}/managed-schema.json`);
const manifest = JSON.parse(readFileSync('src/manifest/manifest.json', 'utf8'));
writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest, null, 2));
console.log('build: OK ->', out);
