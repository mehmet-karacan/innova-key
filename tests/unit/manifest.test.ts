import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync(new URL('../../src/manifest/manifest.json', import.meta.url), 'utf8'));

const FORBIDDEN = [
  'cookies', 'history', 'webRequest', 'webRequestBlocking', 'debugger', 'management', 'nativeMessaging',
  'identity', 'unlimitedStorage', 'offscreen', '<all_urls>', 'tabs', 'clipboardRead',
];

describe('manifest sozlesmesi (AKTIF_GOREV §5.1-§5.2)', () => {
  it('MV3, incognito kapali, dis mesaj ve WAR yok', () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.incognito).toBe('not_allowed');
    expect(manifest.externally_connectable).toBeUndefined();
    expect(manifest.web_accessible_resources).toBeUndefined();
  });

  it('izin listesi tam olarak zorunlu kume; yasak izin yok', () => {
    expect([...manifest.permissions].sort()).toEqual(
      ['activeTab', 'alarms', 'idle', 'scripting', 'storage', 'webNavigation'],
    );
    for (const f of FORBIDDEN) {
      expect(manifest.permissions).not.toContain(f);
      expect(manifest.host_permissions).not.toContain(f);
      expect(manifest.optional_permissions ?? []).not.toContain(f);
    }
  });

  it('opsiyonel izinler: yalniz clipboardWrite (clipboardRead yok); host opsiyoneli topluca istenmez', () => {
    expect(manifest.optional_permissions).toEqual(['clipboardWrite']);
    expect(manifest.optional_permissions).not.toContain('clipboardRead');
  });

  it('host izinleri: yalniz innova.com.tr; genis kume yalniz opsiyonel', () => {
    expect(manifest.host_permissions).toEqual(['https://*.innova.com.tr/*']);
    expect(manifest.optional_host_permissions).toEqual(['https://*/*']);
  });

  it('CSP birebir spec', () => {
    const csp: string = manifest.content_security_policy.extension_pages;
    const parts = csp.split(';').map((s) => s.trim()).filter(Boolean);
    expect(parts).toEqual([
      "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self'", "img-src 'self' data:",
      "font-src 'self'", "connect-src 'none'", "worker-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
    ]);
    expect(csp).not.toMatch(/unsafe-eval(?!')|unsafe-inline|https?:/);
  });

  it('statik content_scripts ve MAIN world yok; match_about_blank kullanilmaz', () => {
    expect(JSON.stringify(manifest)).not.toMatch(/"world"\s*:\s*"MAIN"|match_about_blank|match_origin_as_fallback/);
  });
});
