import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const sources = walk('src').filter((f) => /\.(ts|js|html)$/.test(f));

describe('A026 sir yasami (statik)', () => {
  it('uretim kaynaginda console/debugger/alert kullanimi yok (log sizintisi yok)', () => {
    for (const f of sources) expect(readFileSync(f, 'utf8'), f).not.toMatch(/\bconsole\.|\bdebugger\b|\balert\(/);
  });

  it('storage.onChanged icerigi loglanmaz ve hic dinlenmez', () => {
    for (const f of sources) expect(readFileSync(f, 'utf8'), f).not.toMatch(/storage\.onChanged/);
  });

  it('master/KEK kalici alana yazan kod yok: localStorage, sessionStorage ve storage.local.set\'te parola/kek anahtari yok', () => {
    for (const f of sources) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/\blocalStorage\b|\bsessionStorage\b/);
      expect(t, f).not.toMatch(/storage\.(local|sync)\.set\([^)]*(master|kek|password)/i);
    }
  });

  it('oturum kaydi alanlari sabit; master/kek alani icermez', () => {
    const t = readFileSync('src/core/session.ts', 'utf8');
    const keys = /const KEYS = \[([^\]]+)\]/.exec(t)![1]!;
    expect(keys).not.toMatch(/master|kek|password/i);
    expect(keys).toMatch(/'dek'/); // DEK acik risk beyani: docs/SECURITY.md
  });

  it('keepalive hileleri yok: setInterval, port ping, offscreen', () => {
    for (const f of sources.filter((x) => x.includes('core'))) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/setInterval|chrome\.offscreen|runtime\.connect\(/);
    }
  });
});
