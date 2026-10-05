/** §11.3: yerel, CSPRNG tabanli parola uretici. Ag, log, zaman damgasi tohumu veya model cagrisi yok. */

export const CHAR_SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?',
} as const;

export type SetName = keyof typeof CHAR_SETS;

/** Karistirilabilen karakterler (isteyen kullanici icin disarida birakilir). */
const AMBIGUOUS = new Set('Il1O0o');

export interface GeneratorOptions {
  /** 16-128, varsayilan 24 */
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  /** true: secilen her kumeden en az bir karakter; sonuna sabit karakter eklenmez, uygunsuz sonuc reddedilir. */
  requireEach: boolean;
  excludeAmbiguous: boolean;
}

export const DEFAULT_OPTIONS: GeneratorOptions = {
  length: 24, lower: true, upper: true, digits: true, symbols: true, requireEach: true, excludeAmbiguous: false,
};

export const MIN_LENGTH = 16;
export const MAX_LENGTH = 128;

/** 32 bit rastgele sayi kaynagi (test icin degistirilebilir; varsayilan tarayici CSPRNG'si). */
export type Rand32 = () => number;
export const cryptoRand32: Rand32 = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

/**
 * [0, max) araliginda modulo yanliligi olmayan tekduze tam sayi: tavan = 2^32 - (2^32 mod max); tavan ve uzeri degerler atilir.
 * Kabul edilen her deger tam olarak floor(tavan / max) kez her sonuca esler.
 */
export function uniformInt(max: number, rand: Rand32 = cryptoRand32): number {
  if (!Number.isInteger(max) || max < 1 || max > 0x100000000) throw new RangeError('max');
  if (max === 1) return 0;
  const limit = 0x100000000 - (0x100000000 % max);
  for (let guard = 0; guard < 1_000_000; guard++) {
    const v = rand() >>> 0;
    if (v < limit) return v % max;
  }
  throw new Error('rastgele kaynak tukendi');
}

export class GeneratorError extends Error {
  constructor(readonly code: 'NO_SET' | 'LENGTH' | 'TOO_FEW') {
    super(code);
    this.name = 'GeneratorError';
  }
}

export function activeSets(o: GeneratorOptions): string[] {
  const names: SetName[] = [];
  if (o.lower) names.push('lower');
  if (o.upper) names.push('upper');
  if (o.digits) names.push('digits');
  if (o.symbols) names.push('symbols');
  return names.map((n) => (o.excludeAmbiguous ? [...CHAR_SETS[n]].filter((c) => !AMBIGUOUS.has(c)).join('') : CHAR_SETS[n]));
}

/** Tahmini entropi (bit): length * log2(havuz). Cevrimdisi bilgi amaclidir; "guvenlik garantisi" degildir. */
export function estimateBits(o: GeneratorOptions): number {
  const pool = activeSets(o).join('').length;
  return pool > 0 ? Math.floor(o.length * Math.log2(pool)) : 0;
}

export function generatePassword(o: GeneratorOptions = DEFAULT_OPTIONS, rand: Rand32 = cryptoRand32): string {
  if (!Number.isInteger(o.length) || o.length < MIN_LENGTH || o.length > MAX_LENGTH) throw new GeneratorError('LENGTH');
  const sets = activeSets(o);
  if (sets.length === 0) throw new GeneratorError('NO_SET');
  const pool = [...sets.join('')];
  if (o.requireEach && sets.length > o.length) throw new GeneratorError('TOO_FEW');

  // Tum uzunluk havuzdan tekduze secilir; "her kume" sarti saglanmazsa sonucun tamami reddedilip yeniden uretilir.
  // Boylece sonuna sabit karakter eklenmez ve sartlari saglayan butun parolalar esit olasilikli kalir.
  for (let attempt = 0; attempt < 10_000; attempt++) {
    let out = '';
    for (let i = 0; i < o.length; i++) out += pool[uniformInt(pool.length, rand)];
    if (!o.requireEach || sets.every((s) => [...out].some((c) => s.includes(c)))) return out;
  }
  throw new GeneratorError('TOO_FEW');
}
