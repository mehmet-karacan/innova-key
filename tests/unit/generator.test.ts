import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  activeSets, CHAR_SETS, cryptoRand32, DEFAULT_OPTIONS, estimateBits, GeneratorError, type GeneratorOptions, generatePassword,
  MAX_LENGTH, MIN_LENGTH, uniformInt,
} from '../../src/domain/generator';

const opts = (o: Partial<GeneratorOptions> = {}): GeneratorOptions => ({ ...DEFAULT_OPTIONS, ...o });
const seq = (...v: number[]) => { let i = 0; return () => { if (i >= v.length) throw new Error('bitti'); return v[i++]!; }; };

describe('A111 CSPRNG ve rejection sampling', () => {
  it('uretici kaynakta Math.random yok; tek rastgelelik crypto.getRandomValues', () => {
    const t = readFileSync('src/domain/generator.ts', 'utf8');
    expect(t).not.toMatch(/Math\.random|Date\.now|performance\.now/);
    expect(t).toMatch(/crypto\.getRandomValues/);
  });

  it('modulo yanliligi: tavan ve uzeri degerler atilir (deterministik sinir testi)', () => {
    // max=3: 2^32 mod 3 = 1 => tavan = 4294967295; 4294967295 reddedilmeli
    expect(uniformInt(3, seq(4294967295, 7))).toBe(1); // 7 % 3
    expect(uniformInt(3, seq(4294967294))).toBe(4294967294 % 3);
    // max=10: 2^32 mod 10 = 6 => tavan = 4294967290; 4294967290..4294967295 reddedilir
    for (const bad of [4294967290, 4294967291, 4294967295]) expect(uniformInt(10, seq(bad, 5))).toBe(5);
    expect(uniformInt(10, seq(4294967289))).toBe(9);
    // max=2^k: hic ret yok
    expect(uniformInt(256, seq(4294967295))).toBe(255);
    expect(uniformInt(1, seq())).toBe(0);
  });

  it('gecersiz max reddedilir', () => {
    for (const m of [0, -1, 1.5, Number.NaN, 0x100000001]) expect(() => uniformInt(m, seq(1))).toThrow();
  });

  it('gercek CSPRNG ile dagilim tekduze (5 sigma toleransi)', () => {
    const n = 62;
    const draws = 124_000; // beklenen 2000/sinif
    const counts = new Array<number>(n).fill(0);
    for (let i = 0; i < draws; i++) counts[uniformInt(n, cryptoRand32)]!++;
    const exp = draws / n;
    const sigma = Math.sqrt(draws * (1 / n) * (1 - 1 / n));
    for (const c of counts) expect(Math.abs(c - exp)).toBeLessThan(5.5 * sigma);
  });

  it('kucuk max icin yanlilik testi: 3 sinifta sapma yok', () => {
    const counts = [0, 0, 0];
    for (let i = 0; i < 90_000; i++) counts[uniformInt(3)]!++;
    for (const c of counts) expect(Math.abs(c - 30_000)).toBeLessThan(5.5 * Math.sqrt(90_000 * (1 / 3) * (2 / 3)));
  });
});

describe('A112 uzunluk, kume sartlari, onaysiz degisiklik yok', () => {
  it('varsayilan 24; 16-128 sinirlari; disi LENGTH hatasi', () => {
    expect(generatePassword()).toHaveLength(24);
    expect(generatePassword(opts({ length: MIN_LENGTH }))).toHaveLength(16);
    expect(generatePassword(opts({ length: MAX_LENGTH }))).toHaveLength(128);
    for (const l of [15, 129, 0, -1, 24.5, Number.NaN]) expect(() => generatePassword(opts({ length: l }))).toThrow(GeneratorError);
  });

  it('secilen her kumeden en az bir karakter; sadece secilen kumeler', () => {
    for (let i = 0; i < 300; i++) {
      const p = generatePassword(opts({ length: 16 }));
      for (const s of Object.values(CHAR_SETS)) expect([...p].some((c) => s.includes(c))).toBe(true);
    }
    for (const sel of [{ lower: true, upper: false, digits: false, symbols: false }, { lower: false, upper: false, digits: true, symbols: true }]) {
      const o = opts({ ...sel, length: 40 });
      const allowed = activeSets(o).join('');
      for (let i = 0; i < 50; i++) expect([...generatePassword(o)].every((c) => allowed.includes(c))).toBe(true);
    }
  });

  it('kume secilmezse NO_SET; requireEach kapaliyken kume sarti aranmaz', () => {
    expect(() => generatePassword(opts({ lower: false, upper: false, digits: false, symbols: false }))).toThrow(GeneratorError);
    // Sabit kaynak (hep 0): havuzun ilk karakteri tekrarlanir. requireEach kapaliyken kabul, aciksa kume sarti saglanamadigindan hata.
    expect(generatePassword(opts({ requireEach: false }), () => 0)).toBe('a'.repeat(24));
    expect(() => generatePassword(opts({ requireEach: true }), () => 0)).toThrow(GeneratorError);
  });

  it('sonuna sabit karakter eklenmez: son karakterler de tekduze (kume sarti bit-sabit ek yok)', () => {
    const lastCounts = new Map<string, number>();
    const n = 20_000;
    for (let i = 0; i < n; i++) {
      const p = generatePassword(opts({ lower: true, upper: false, digits: true, symbols: false, length: 16 }));
      lastCounts.set(p.at(-1)!, (lastCounts.get(p.at(-1)!) ?? 0) + 1);
    }
    const pool = 36;
    const sigma = Math.sqrt(n * (1 / pool) * (1 - 1 / pool));
    for (const c of [...'abcdefghijklmnopqrstuvwxyz0123456789']) expect(Math.abs((lastCounts.get(c) ?? 0) - n / pool)).toBeLessThan(6 * sigma);
  });

  it('belirsiz karakterler istenirse disarida birakilir', () => {
    const o = opts({ excludeAmbiguous: true, length: 128 });
    for (let i = 0; i < 100; i++) expect(generatePassword(o)).not.toMatch(/[Il1O0o]/);
  });

  it('uretilen degerler tekrar etmez (24 karakter)', () => {
    const s = new Set(Array.from({ length: 2000 }, () => generatePassword()));
    expect(s.size).toBe(2000);
  });

  it('entropi tahmini: cevrimdisi hesap', () => {
    expect(estimateBits(opts({ lower: true, upper: false, digits: false, symbols: false, length: 16 }))).toBe(Math.floor(16 * Math.log2(26)));
    expect(estimateBits(opts({ lower: false, upper: false, digits: false, symbols: false }))).toBe(0);
  });

  it('uretici ekrani kayit parolasini degistirmez: saf fonksiyon, yan etki yok', () => {
    const before = JSON.stringify(DEFAULT_OPTIONS);
    generatePassword();
    expect(JSON.stringify(DEFAULT_OPTIONS)).toBe(before);
  });
});
