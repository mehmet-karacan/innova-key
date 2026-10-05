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

  it('storage.onChanged yalniz policy-chrome.ts\'te dinlenir ve degisen icerige (changes/newValue/oldValue) bakilmaz', () => {
    for (const f of sources) {
      const t = readFileSync(f, 'utf8');
      if (!/storage\.onChanged/.test(t)) continue;
      expect(f.replace(/\\/g, '/'), f).toMatch(/src\/core\/policy-chrome\.ts$/);
      expect(t).not.toMatch(/newValue|oldValue|changes\./);
      expect(t).toMatch(/area !== 'managed'/); // yalniz managed alani
    }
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

  it('A075: test hostu istisnasi (allowTestHosts: true) uretim kaynaginda hicbir yerde acilmaz', () => {
    for (const f of sources) expect(readFileSync(f, 'utf8'), f).not.toMatch(/allowTestHosts\s*:\s*true/);
  });

  it('A071/A072: permissions.request yalniz popup.ts icinde, tek yerde, kullanici tiklamasinda ve yalniz tek host deseniyle', () => {
    const hits = sources.filter((f) => /permissions\.request\(/.test(readFileSync(f, 'utf8')));
    expect(hits.map((f) => f.replace(/\\/g, '/'))).toEqual(['src/ui/popup.ts']);
    const t = readFileSync('src/ui/popup.ts', 'utf8');
    expect((t.match(/permissions\.request\(/g) ?? []).length).toBe(1);
    expect(t).toMatch(/btn\.onclick = async \(\) => \{[\s\S]*?permissions\.request\(\{ origins: \[pattern\] \}\)/);
    expect(t).not.toMatch(/https:\/\/\*\/\*|<all_urls>/);
  });
});
