import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string; scripts: Record<string, string> };
const manifest = JSON.parse(readFileSync('src/manifest/manifest.json', 'utf8')) as { version: string; permissions: string[]; optional_permissions: string[]; host_permissions: string[] };
const docs = readdirSync('docs').filter((f) => f.endsWith('.md'));
const text = (f: string) => readFileSync(`docs/${f}`, 'utf8');

describe('belgeli teslim gercek build ile uyumlu (A158)', () => {
  it('zorunlu belge seti mevcut: kullanici, guvenlik, izin, yedek, yonetici, olay mudahalesi, yayin, teslim', () => {
    for (const f of ['USER-GUIDE.md', 'SECURITY.md', 'THREAT-MODEL.md', 'PERMISSIONS.md', 'BACKUP-RECOVERY.md', 'ADMIN-GUIDE.md', 'POLICY.md', 'INCIDENT-RESPONSE.md', 'RELEASE.md', 'DELIVERY.md', 'BROWSER-ACCEPTANCE.md']) {
      expect(existsSync(`docs/${f}`), f).toBe(true);
      expect(text(f).length, f).toBeGreaterThan(400);
    }
  });

  it('belgelerde gecen `npm run <komut>` ifadeleri package.json icinde gercekten vardir', () => {
    const missing: string[] = [];
    for (const f of docs) {
      for (const m of text(f).matchAll(/npm run ([a-z][a-z0-9:-]*)/g)) if (!(m[1]! in pkg.scripts)) missing.push(`${f}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });

  it('manifestteki her izin ve host izni PERMISSIONS.md icinde gerekcesiyle anilir; yasak izin yok', () => {
    const t = text('PERMISSIONS.md');
    for (const p of [...manifest.permissions, ...manifest.optional_permissions]) expect(t, p).toContain(`\`${p}\``);
    for (const h of manifest.host_permissions) expect(t, h).toContain(h);
    for (const forbidden of ['cookies', 'history', 'webRequest', 'debugger', 'management', 'nativeMessaging', 'tabs', 'clipboardRead', 'unlimitedStorage']) {
      expect(manifest.permissions, forbidden).not.toContain(forbidden);
      expect(manifest.optional_permissions, forbidden).not.toContain(forbidden);
    }
  });

  it('paket ve manifest surumu esit; yayin belgesi paketin imzasiz oldugunu ve sahte onay olmadigini soyler', () => {
    expect(pkg.version).toBe(manifest.version);
    expect(text('RELEASE.md')).toMatch(/imzasız/);
    expect(text('DELIVERY.md')).toMatch(/İmzasız/);
    expect(text('DELIVERY.md')).toMatch(/BLOCKED_EXTERNAL/);
    // uydurma sertifika/onay iddiasi yok: "sertifika" yalniz olumsuz baglamda gecer
    for (const f of docs) {
      for (const line of text(f).split('\n')) {
        if (/sertifika/i.test(line)) expect(line, `${f}: ${line.slice(0, 80)}`).toMatch(/değil|yok|olmayan|sahip değil|uydurul|iddia|denmez|sunulmaz|talep|kimlik|HTTPS|sertifikası/i);
      }
    }
  });

  it('belgelerde acik TODO/FIXME isareti yok', () => {
    for (const f of docs) expect(text(f), f).not.toMatch(/\bTODO\b|\bFIXME\b/);
  });
});
