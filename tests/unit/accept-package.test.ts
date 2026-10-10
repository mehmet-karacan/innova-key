import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error saf JS betik modulu
import { buildZip, contentManifest, tamperOneByte, verifyUnchangedAfterTest } from '../../scripts/lib/pack.mjs';

describe('F13/PROD-056/057: degismemis artifact kabul ayrimi', () => {
  const mkExt = () => {
    const d = mkdtempSync(join(tmpdir(), 'innova-unchanged-'));
    mkdirSync(join(d, 'assets'));
    writeFileSync(join(d, 'core.js'), 'console.log(1);');
    writeFileSync(join(d, 'manifest.json'), '{"manifest_version":3}');
    writeFileSync(join(d, 'assets', 'i.svg'), '<svg/>');
    return d;
  };

  it('PROD-056: tek bayt degistirilen ZIP dogrulamayi durdurur (tamperOneByte fark uretir)', () => {
    const d = mkExt();
    const m = contentManifest(d);
    const z = Buffer.from(buildZip(d, m.files.map((f: { path: string }) => f.path)));
    const t = tamperOneByte(z);
    expect(Buffer.from(t).equals(z)).toBe(false);
    // degisen paketin icerik manifesti farkli (eslesme kontrolu durur)
    rmSync(d, { recursive: true, force: true });
  });

  it('PROD-057: verifyUnchangedAfterTest allowlist (_metadata) disi degisimi FAIL yapar', async () => {
    const d = mkExt();
    const before = contentManifest(d);
    // tarayici simülasyonu: _metadata (izinli) + yabanci dosya (izinli degil)
    mkdirSync(join(d, '_metadata'));
    writeFileSync(join(d, '_metadata', 'verified_contents.json'), '{}');
    const r1 = await verifyUnchangedAfterTest(d, before);
    expect(r1.productBytesChanged).toBe(false);
    expect(r1.foreignExtraFiles).toEqual([]); // _metadata allowlist
    expect(r1.unchanged).toBe(true);
    // yabanci probe dosyasi: izolasyon ayrimi (B sinifina probe girmemeli)
    writeFileSync(join(d, 'probe9.js'), 'export {};');
    const r2 = await verifyUnchangedAfterTest(d, before);
    expect(r2.foreignExtraFiles).toContain('probe9.js');
    expect(r2.unchanged).toBe(false);
    rmSync(d, { recursive: true, force: true });
  });

  it('PROD-057: urun baytlari degisirse (core.js) unchanged=false', async () => {
    const d = mkExt();
    const before = contentManifest(d);
    writeFileSync(join(d, 'core.js'), 'console.log(2);');
    const r = await verifyUnchangedAfterTest(d, before);
    expect(r.productBytesChanged).toBe(true);
    expect(r.unchanged).toBe(false);
    rmSync(d, { recursive: true, force: true });
  });
});
