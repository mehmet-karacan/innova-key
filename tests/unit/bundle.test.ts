import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dist = new URL('../../dist/extension/', import.meta.url);
const built = existsSync(new URL('manifest.json', dist));

describe.skipIf(!built)('bundle ayrimi (A007, kismi)', () => {
  const read = (f: string) => readFileSync(new URL(f, dist), 'utf8');

  it('uretim paketinde test hostu istisnasi acik degil', () => {
    for (const f of readdirSync(dist).filter((x) => x.endsWith('.js'))) expect(read(f), f).not.toMatch(/allowTestHosts\s*:\s*true/);
  });

  it('content script KDF/hash-wasm/UI kodu icermez ve kucuktur', () => {
    const c = read('content.js');
    expect(c.length).toBeLessThan(40_000); // gercek form kesfi/doldurma kodu; KDF/kripto/kasa kodu giremez
    expect(c).not.toMatch(/argon2|hash-?wasm|WebAssembly|storage\.session/i);
  });

  it('core WASM/KDF kutuphanesi icermez (profil adi sabiti serbest); kucuk kalir', () => {
    const c = read('core.js');
    expect(c).not.toMatch(/WebAssembly|hash-wasm/i);
    expect(c.length).toBeLessThan(200_000); // W08 sonrasi ~145 KB (doldurma+kaydetme+tasima); hash-wasm girerse WebAssembly kontrolu zaten yakalar; ZIP butcesi ayri (budget)
    expect(read('kdf.js')).toMatch(/WebAssembly/); // KDF yalniz kdf worker'inda
  });

  it('paket icinde fixture, HMR, test koku veya uzak URL yok', () => {
    for (const f of readdirSync(dist)) {
      if (!/\.(js|html|json|css)$/.test(f)) continue;
      const t = read(f);
      // 'localhost' kelimesi URL dogrulayicinin reddetme kontrolunde gecer; gercek bir yerel adres/uc nokta aranir
      expect(t, f).not.toMatch(/fixture\.innova|hot-update|sourceMappingURL|(?:https?|wss?):\/\/(?:localhost|127\.0\.0\.1|\[::1\])/);
      // Uzak adres yok. Tek istisna: form yer tutucusu ve kurumsal desen sabitleri (ornek.com.tr = alan adi orneg, innova.com.tr = kurumsal kok);
      // bunlar hicbir ag cagrisinda kullanilmaz (CSP connect-src 'none').
      if (f.endsWith('.js')) expect(t, f).not.toMatch(/https?:\/\/(?!www\.w3\.org|[a-z0-9.-]*\.?ornek\.com\.tr|\*\.innova\.com\.tr)[a-z0-9.-]+\.[a-z]{2,}/i);
    }
  });
});
