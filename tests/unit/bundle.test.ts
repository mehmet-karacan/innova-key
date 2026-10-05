import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dist = new URL('../../dist/extension/', import.meta.url);
const built = existsSync(new URL('manifest.json', dist));

describe.skipIf(!built)('bundle ayrimi (A007, kismi)', () => {
  const read = (f: string) => readFileSync(new URL(f, dist), 'utf8');

  it('content script KDF/hash-wasm/UI kodu icermez ve kucuktur', () => {
    const c = read('content.js');
    expect(c.length).toBeLessThan(2000);
    expect(c).not.toMatch(/argon2|hash-?wasm|WebAssembly|storage\.session/i);
  });

  it('core WASM veya KDF kutuphanesi icermez', () => {
    expect(read('core.js')).not.toMatch(/argon2|WebAssembly/i);
  });

  it('paket icinde fixture, HMR, test koku veya uzak URL yok', () => {
    for (const f of readdirSync(dist)) {
      if (!/\.(js|html|json|css)$/.test(f)) continue;
      const t = read(f);
      expect(t, f).not.toMatch(/fixture\.innova|localhost|hot-update|sourceMappingURL/);
      if (f.endsWith('.js')) expect(t, f).not.toMatch(/https?:\/\/(?!www\.w3\.org)[a-z0-9.-]+\.[a-z]{2,}/i);
    }
  });
});
