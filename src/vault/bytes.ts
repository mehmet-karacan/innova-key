import { VaultError } from './errors';

const encoder = new TextEncoder();
const decoderFatal = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export const utf8 = (s: string): Uint8Array => encoder.encode(s);
export const utf8Length = (s: string): number => encoder.encode(s).length;

/** Hatali UTF-8 icin fatal; BOM silinmez (ignoreBOM) ki cagiran reddedebilsin. */
export function utf8DecodeStrict(b: Uint8Array): string {
  try {
    return decoderFatal.decode(b);
  } catch {
    throw new VaultError('INVALID_VAULT');
  }
}

export function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

export function u32be(n: number): Uint8Array {
  if (!Number.isInteger(n) || n < 0 || n > 0xffffffff || Object.is(n, -0)) throw new VaultError('INVALID_INPUT');
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, false);
  return b;
}

export function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i]! ^ b[i]!;
  return d === 0;
}

export function b64enc(u: Uint8Array): string {
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Dolgulu standart Base64 alfabesi icin DOGRUSAL tarama. Onceki surum dev bir duzenli ifade kullaniyordu; birkac MB'lik
 * (yasal boyutta, < 8 MiB) kasalarda motorun yigin siniri asilip kasa kaydedilemez/acilamaz oluyordu (A150).
 */
function isStrictB64Shape(s: string): boolean {
  const n = s.length;
  if (n % 4 !== 0) return false;
  let end = n;
  if (n > 0 && s.charCodeAt(n - 1) === 61) end = n - (n > 1 && s.charCodeAt(n - 2) === 61 ? 2 : 1); // 1 veya 2 dolgu, yalniz sonda
  for (let i = 0; i < end; i++) {
    const c = s.charCodeAt(i);
    const ok = (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 43 || c === 47;
    if (!ok) return false;
  }
  return true;
}

/** RFC 4648 standart, dolgulu, canonical (artik bitler sifir) Base64; aksi halde INVALID_VAULT. */
export function b64decStrict(s: string): Uint8Array {
  if (typeof s !== 'string' || !isStrictB64Shape(s)) throw new VaultError('INVALID_VAULT');
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  if (b64enc(out) !== s) throw new VaultError('INVALID_VAULT');
  return out;
}

export function toHex(b: Uint8Array): string {
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function fromHex(h: string): Uint8Array {
  const out = new Uint8Array(h.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export type Rng = (n: number) => Uint8Array;

/** Tek rastgelelik kaynagi: tarayici CSPRNG'si. */
export const randomBytes: Rng = (n) => crypto.getRandomValues(new Uint8Array(n));
