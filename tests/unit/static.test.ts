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

  it('A071/A072: host izni (origins) istegi yalniz popup.ts icinde, tek yerde, kullanici tiklamasinda ve tek host deseniyle; diger istek yalniz clipboardWrite', () => {
    const calls = sources.flatMap((f) => (readFileSync(f, 'utf8').match(/permissions\.request\(\{[^}]*\}\)/g) ?? []).map((c) => [f.replace(/\\/g, '/'), c] as const));
    const hostCalls = calls.filter(([, c]) => /origins/.test(c));
    expect(hostCalls.map(([f]) => f)).toEqual(['src/ui/popup.ts']);
    const others = calls.filter(([, c]) => !/origins/.test(c));
    for (const [f, c] of others) expect(c, f).toMatch(/permissions: \['clipboardWrite'\]/); // yalniz opsiyonel pano yazma izni
    const t = readFileSync('src/ui/popup.ts', 'utf8');
    expect(t).toMatch(/btn\.onclick = async \(\) => \{[\s\S]*?permissions\.request\(\{ origins: \[pattern\] \}\)/);
    expect(t).not.toMatch(/https:\/\/\*\/\*|<all_urls>/);
  });

  it('A115/CSP: arayuzde satir ici stil, inline olay isleyicisi ve innerHTML/outerHTML/insertAdjacentHTML yok', () => {
    for (const f of sources.filter((x) => /src[\\/]ui/.test(x))) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/style\s*:\s*['"`]|\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write|setAttribute\(\s*['"]on\w+/);
      if (f.endsWith('.html')) expect(t, f).not.toMatch(/\sstyle\s*=|\son\w+\s*=|<script(?![^>]*\ssrc=)/i);
    }
  });

  it('A114 pano durustlugu: pano okuma yok, panoyu zamanlayicilarla/gizlice silme yok, yalniz acik yazma', () => {
    for (const f of sources) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/clipboard\.read\(|clipboard\.readText|clipboardRead|execCommand\(\s*['"](paste|cut)/);
      const writes = t.match(/clipboard\.writeText\(([^)]*)\)/g) ?? [];
      // yalniz kullanici tiklamasi isleyicilerinde (app.ts / generator-ui.ts) ve parola degiskeniyle; bos metinle "silme" yok
      for (const w of writes) expect(w, f).not.toMatch(/writeText\(\s*(''|""|``)\s*\)/);
    }
    const writers = sources.filter((f) => /clipboard\.writeText\(/.test(readFileSync(f, 'utf8'))).map((f) => f.replace(/\\/g, '/'));
    expect(writers).toEqual(['src/ui/app.ts']);
  });
});
