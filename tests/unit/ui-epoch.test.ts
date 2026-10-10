import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * F12/PROD-041/042/043: UI durum guvenligi — gecikmiş cevaplar eski view/state'e yazilmaz, sifre gosterilmez,
 * clipboard/download canlandirilmaz. UI kodu DOM'a bagli oldugundan birim ortaminda kaynak kontratlari statik olarak
 * sinonirlenir; gercek UI akisi tarayici kabulunde ayrı sınanır (instrumented, untouched paket degil).
 */
const app = (): string => readFileSync('src/ui/app.ts', 'utf8');

describe('F12: UI lifecycle epoch kontratlari (statik)', () => {
  it('PROD-041: loadList ve refreshDetail uiEpoch baglamini alir ve await sonrasi karsilastirir', () => {
    const s = app();
    expect(s).toContain('uiEpoch');
    expect(s).toContain('const ep = S.uiEpoch');
    expect(s.match(/ep !== S\.uiEpoch/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
  });

  it('PROD-042: reveal ve copy await sonrasi epoch degistiyse sifre gosterilmez/panoya yazilmaz', () => {
    const s = app();
    const reveal = s.slice(s.indexOf("id: 'btn-reveal'"), s.indexOf("id: 'btn-copy'"));
    const copy = s.slice(s.indexOf("id: 'btn-copy'"), s.indexOf("id: 'btn-edit'"));
    expect(reveal).toContain('ep !== S.uiEpoch');
    expect(copy).toContain('ep !== S.uiEpoch');
    // clipboard yazimi epoch kontrolunden SONRA gelmeli
    expect(copy.indexOf('ep !== S.uiEpoch')).toBeLessThan(copy.indexOf('navigator.clipboard.writeText'));
  });

  it('PROD-043: wipeSession uiEpoch arttirir (kilit/vault degisimi gecikmiş cevaplari atar)', () => {
    const s = app();
    const wipe = s.slice(s.indexOf('function wipeSession'), s.indexOf('function render'));
    expect(wipe).toContain('S.uiEpoch++');
  });
});
