/** §9.1: WHATWG URL ile normalizasyon. Locale donusumu, www silme, registrable-domain genisletme yok. */

export type UrlReject =
  | 'INVALID_URL' | 'NOT_HTTPS' | 'USERINFO' | 'TRAILING_DOT' | 'UNSUPPORTED_HOST' | 'EMPTY_HOST';

export interface NormalizedUrl {
  /** Protokol + punycode host + (varsayilan olmayan) port. */
  origin: string;
  host: string;
  /** '' => varsayilan 443. */
  port: string;
  pathname: string;
}

export type NormalizeResult = { ok: true; url: NormalizedUrl } | { ok: false; reason: UrlReject };

export interface NormalizeOptions {
  /** YALNIZ test yapilandirmasi: `.test` hostlarina izin ver. Uretimde false. */
  allowTestHosts?: boolean;
}

const IPV4 = /^\d{1,10}(?:\.\d{1,10}){0,3}$/;
const LDH_HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

export function normalizeUrl(input: unknown, opts: NormalizeOptions = {}): NormalizeResult {
  if (typeof input !== 'string' || input.length === 0 || input.length > 4096) return { ok: false, reason: 'INVALID_URL' };
  let u: URL;
  try {
    u = new URL(input);
  } catch {
    return { ok: false, reason: 'INVALID_URL' };
  }
  if (u.protocol !== 'https:') return { ok: false, reason: 'NOT_HTTPS' }; // http, file, data, blob, javascript, about, chrome-extension...
  if (u.username !== '' || u.password !== '') return { ok: false, reason: 'USERINFO' };
  const host = u.hostname;
  if (host === '') return { ok: false, reason: 'EMPTY_HOST' };
  if (host.endsWith('.')) return { ok: false, reason: 'TRAILING_DOT' }; // sessiz duzeltme yok
  // WHATWG ayristirici '*' gibi karakterleri host'ta kabul eder; joker izin deseni uretilmesin diye yalniz LDH etiketleri (punycode dahil)
  if (!LDH_HOST.test(host)) return { ok: false, reason: 'UNSUPPORTED_HOST' };
  if (host.startsWith('[') || IPV4.test(host)) return { ok: false, reason: 'UNSUPPORTED_HOST' }; // IP
  if (host === 'localhost' || host.endsWith('.localhost')) return { ok: false, reason: 'UNSUPPORTED_HOST' };
  if (!host.includes('.')) return { ok: false, reason: 'UNSUPPORTED_HOST' }; // tek etiketli ic ag adlari
  if (!opts.allowTestHosts && (host === 'test' || host.endsWith('.test'))) return { ok: false, reason: 'UNSUPPORTED_HOST' };
  return { ok: true, url: { origin: u.origin, host, port: u.port, pathname: u.pathname } };
}

/** Kurumsal kesif: tam kok veya gercek alt alan; varsayilan port (443) sart. Kesif tek basina otomatik ifsa yetkisi degildir. */
export function isCorporateHost(host: string, port: string): boolean {
  return port === '' && (host === 'innova.com.tr' || host.endsWith('.innova.com.tr'));
}

// ---- IDN gosterimi (RFC 3492 punycode cozme; arayuzde ASCII ile birlikte gosterilir) ----

const BASE = 36;
const T_MIN = 1;
const T_MAX = 26;
const SKEW = 38;
const DAMP = 700;
const INITIAL_BIAS = 72;
const INITIAL_N = 128;

function adapt(delta: number, numPoints: number, first: boolean): number {
  let d = first ? Math.floor(delta / DAMP) : delta >> 1;
  d += Math.floor(d / numPoints);
  let k = 0;
  while (d > ((BASE - T_MIN) * T_MAX) >> 1) {
    d = Math.floor(d / (BASE - T_MIN));
    k += BASE;
  }
  return k + Math.floor(((BASE - T_MIN + 1) * d) / (d + SKEW));
}

const digit = (c: number): number => (c >= 48 && c <= 57 ? c - 22 : c >= 97 && c <= 122 ? c - 97 : c >= 65 && c <= 90 ? c - 65 : BASE);

/** Gecersiz girdide null. */
export function punycodeDecode(input: string): string | null {
  const out: number[] = [];
  const basic = input.lastIndexOf('-');
  for (let j = 0; j < Math.max(basic, 0); j++) {
    const c = input.charCodeAt(j);
    if (c >= 0x80) return null;
    out.push(c);
  }
  let n = INITIAL_N;
  let i = 0;
  let bias = INITIAL_BIAS;
  for (let idx = basic > 0 ? basic + 1 : 0; idx < input.length; ) {
    const oldi = i;
    for (let w = 1, k = BASE; ; k += BASE) {
      if (idx >= input.length) return null;
      const d = digit(input.charCodeAt(idx++));
      if (d >= BASE) return null;
      i += d * w;
      const t = k <= bias ? T_MIN : k >= bias + T_MAX ? T_MAX : k - bias;
      if (d < t) break;
      w *= BASE - t;
    }
    bias = adapt(i - oldi, out.length + 1, oldi === 0);
    n += Math.floor(i / (out.length + 1));
    i %= out.length + 1;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}

export interface HostDisplay {
  ascii: string;
  unicode: string;
  /** xn-- etiketi iceriyor: Unicode ile ASCII birlikte gosterilmeli. */
  isIdn: boolean;
  /** Ayni etiket icinde Latin ile Kiril/Yunan karisimi (lookalike suphesi). */
  mixedScript: boolean;
}

const scriptOf = (cp: number): 'latin' | 'cyrillic' | 'greek' | 'other' =>
  (cp >= 0x41 && cp <= 0x24f) || (cp >= 0x1e00 && cp <= 0x1eff) ? 'latin'
    : cp >= 0x400 && cp <= 0x52f ? 'cyrillic'
      : cp >= 0x370 && cp <= 0x3ff ? 'greek' : 'other';

export function displayHost(asciiHost: string): HostDisplay {
  let isIdn = false;
  let mixed = false;
  const labels = asciiHost.split('.').map((l) => {
    if (!l.startsWith('xn--')) return l;
    isIdn = true;
    const dec = punycodeDecode(l.slice(4));
    if (dec === null) return l;
    const scripts = new Set([...dec].map((ch) => scriptOf(ch.codePointAt(0)!)).filter((s) => s !== 'other'));
    if (scripts.size > 1) mixed = true;
    return dec;
  });
  return { ascii: asciiHost, unicode: labels.join('.'), isIdn, mixedScript: mixed };
}

/** Eklenti izin deseni: yalniz tam host; port host izninin parcasi degildir (port exact-origin kontrolunde). */
export function permissionPatternFor(input: string, opts: NormalizeOptions = {}): string | null {
  const n = normalizeUrl(input, opts);
  return n.ok ? `https://${n.url.host}/*` : null;
}
