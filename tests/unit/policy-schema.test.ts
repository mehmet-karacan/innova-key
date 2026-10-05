import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_POLICY, parsePolicy } from '../../src/domain/policy';

const read = (p: string) => readFileSync(p, 'utf8');
const schema = JSON.parse(read('policies/managed-schema.json'));
const manifest = JSON.parse(read('src/manifest/manifest.json'));

describe('A135 managed-schema.json ve ornekler', () => {
  it('manifest sema dosyasina baglanir ve paket ayni dosyayi kopyalar', () => {
    expect(manifest.storage.managed_schema).toBe('managed-schema.json');
    expect(read('scripts/build.mjs')).toMatch(/policies\/managed-schema\.json/);
  });

  it('sema alanlari Policy alanlariyla birebir ve tipleri uyumlu', () => {
    expect(Object.keys(schema.properties).sort()).toEqual(Object.keys(DEFAULT_POLICY).sort());
    for (const [k, v] of Object.entries(DEFAULT_POLICY)) {
      const t = schema.properties[k].type;
      expect(t, k).toBe(typeof v === 'boolean' ? 'boolean' : typeof v === 'number' ? 'integer' : 'array');
    }
  });

  it('sema minimum/maximum/pattern kullanmaz (tarayici sessizce dusurmesin; dogrulama uzantida, fail-closed)', () => {
    expect(JSON.stringify(schema)).not.toMatch(/"(minimum|maximum|pattern|enum|format)"/);
    expect(schema.additionalProperties).toBeUndefined();
  });

  it.each(['policies/chrome/3rdparty-policy.example.json', 'policies/edge/3rdparty-policy.example.json'])('%s gecerli politika uretir', (f) => {
    const j = JSON.parse(read(f));
    const policy = j['3rdparty'].extensions['__EXTENSION_ID__'];
    expect(parsePolicy(policy).status).toBe('OK');
    expect(Object.keys(policy).sort()).toEqual(Object.keys(DEFAULT_POLICY).sort());
    expect(read(f)).not.toMatch(/\b[a-p]{32}\b/); // gercek uzanti kimligi yok (yer tutucu)
  });

  it.each(['policies/chrome/windows-registry.example.reg', 'policies/edge/windows-registry.example.reg'])('%s yer tutucu ve alan tamligi', (f) => {
    const t = read(f);
    expect(t).toContain('__EXTENSION_ID__');
    expect(t).not.toMatch(/\b[a-p]{32}\b/);
    for (const k of Object.keys(DEFAULT_POLICY)) expect(t, k).toContain(`"${k}"`.replace('"approvedAutoFillOrigins"', 'approvedAutoFillOrigins').replace('"blockedOrigins"', 'blockedOrigins'));
    expect(t).toMatch(/Policies\\(Google\\Chrome|Microsoft\\Edge)\\3rdparty\\extensions/);
    expect(t).not.toMatch(/https:\/\/\*/); // joker origin yok
  });
});
