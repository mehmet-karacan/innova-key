import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/ui/ui.css', 'utf8');

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]!] = m[2]!.toLowerCase();
  return out;
}
const light = tokens(/:root\s*\{([^}]*)\}/.exec(css)![1]!);
const darkOver = tokens(/:root\.theme-dark\s*\{([^}]*)\}/.exec(css)![1]!);
const darkSystem = tokens(/@media \(prefers-color-scheme: dark\)\s*\{\s*:root:not\(\.theme-light\)\s*\{([^}]*)\}/.exec(css)![1]!);
const dark = { ...light, ...darkOver };

const chan = (v: number) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
function lum(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * chan((n >> 16) & 255) + 0.7152 * chan((n >> 8) & 255) + 0.0722 * chan(n & 255);
}
export function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}

// [on, background, minimum]. Normal metin 4.5:1; kullanici arayuzu bilesenleri ve odak 3:1 (WCAG 2.2 SC 1.4.3 / 1.4.11)
const TEXT_PAIRS: Array<[string, string, number]> = [
  ['text', 'bg', 4.5], ['text', 'surface', 4.5], ['text', 'surface-2', 4.5],
  ['muted', 'bg', 4.5], ['muted', 'surface', 4.5], ['muted', 'surface-2', 4.5],
  ['accent-text', 'accent', 4.5], ['danger-text', 'danger', 4.5],
  ['accent-soft-text', 'accent-soft', 4.5], ['danger-soft-text', 'danger-soft', 4.5],
  ['warn-soft-text', 'warn-soft', 4.5], ['ok-soft-text', 'ok-soft', 4.5],
  ['link', 'bg', 4.5], ['link', 'surface', 4.5],
  ['text', 'accent-soft', 4.5],
  ['header-text', 'header-bg', 4.5], ['header-muted', 'header-bg', 4.5],
];
const UI_PAIRS: Array<[string, string, number]> = [
  ['border', 'surface', 3], ['border', 'bg', 3], ['focus', 'surface', 3], ['focus', 'bg', 3], ['danger', 'surface', 3], ['accent', 'surface', 3],
];

describe('A119 kontrast (tasarim belirtecleri, WCAG 2.2)', () => {
  it.each([['acik', light], ['koyu', dark]] as const)('%s tema: metin ciftleri >= 4.5:1', (_n, t) => {
    for (const [on, bg, min] of TEXT_PAIRS) {
      const r = ratio(t[on]!, t[bg]!);
      expect(r, `${on} / ${bg} = ${r.toFixed(2)}`).toBeGreaterThanOrEqual(min);
    }
  });

  it.each([['acik', light], ['koyu', dark]] as const)('%s tema: arayuz bilesenleri ve odak halkasi >= 3:1', (_n, t) => {
    for (const [on, bg, min] of UI_PAIRS) {
      const r = ratio(t[on]!, t[bg]!);
      expect(r, `${on} / ${bg} = ${r.toFixed(2)}`).toBeGreaterThanOrEqual(min);
    }
  });

  it('koyu tema: "Sistem" (medya sorgusu) ve "Koyu" (sinif) ayni renk degerlerini kullanir', () => {
    const colorKeys = Object.keys(darkOver).filter((k) => k !== 'shadow');
    for (const k of colorKeys) expect(darkSystem[k], k).toBe(darkOver[k]);
  });

  it('avatar renkleri uzerinde beyaz harf >= 4.5:1', () => {
    const avatars = [...css.matchAll(/\.avatar(?:\.av\d)?\s*\{[^}]*background:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1]!.toLowerCase());
    expect(avatars.length).toBeGreaterThanOrEqual(6);
    for (const bg of avatars) expect(ratio('#ffffff', bg), bg).toBeGreaterThanOrEqual(4.5);
  });

  it('marka kirmizisi metin rengi olarak kullanilmaz (yalniz dekoratif)', () => {
    expect(css).not.toMatch(/(^|[^-])color\s*:\s*var\(--brand-red\)/m);
    expect(css).not.toMatch(/background(-color)?\s*:\s*var\(--brand-red\)/);
  });

  it('dokunma hedefi 44px, odak halkasi ve azaltilmis hareket kurallari var', () => {
    expect(css).toMatch(/button[^{]*\{[^}]*min-height:\s*44px/s);
    expect(css).toMatch(/input\[type="text"\][^{]*\{[^}]*min-height:\s*44px/s);
    expect(css).toMatch(/:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--focus\)/);
    expect(css).toMatch(/prefers-reduced-motion/);
  });

  it('logo: oran bozulmaz (yalniz yukseklik), min 25px, guvenlik alani N harfi genisligi', () => {
    expect(css).toMatch(/--logo-h:\s*28px/);
    expect(css).toMatch(/--logo-w:\s*calc\(var\(--logo-h\) \* 825\.84 \/ 157\.13\)/);
    expect(css).toMatch(/--clear:\s*calc\(var\(--logo-w\) \* 0\.178\)/);
    expect(css).toMatch(/\.logo\s*\{[^}]*height:\s*var\(--logo-h\);[^}]*width:\s*auto/s);
    expect(css).not.toMatch(/\.logo[^{]*\{[^}]*(transform|rotate|filter|opacity)/s); // rehber: dondurme/renk degisikligi yok
  });

  it('HTML sayfalari: lang=tr, baslik, viewport; logo dosyalari degistirilmemis kopya', () => {
    for (const f of ['src/ui/vault.html', 'src/ui/popup.html']) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).toMatch(/<html lang="tr">/);
      expect(t, f).toMatch(/<title>[^<]+<\/title>/);
      expect(t, f).toMatch(/name="viewport"/);
    }
    const svg = readFileSync('src/assets/innova-logo.svg', 'utf8');
    expect(svg).toContain('viewBox="0 0 825.84 157.13"');
    expect(svg).toContain('#e92231');
    expect(svg).toContain('#231f20');
    expect(readFileSync('src/assets/innova-logo-beyaz.svg', 'utf8')).toContain('fill: #fff');
  });
});
