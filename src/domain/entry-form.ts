import { LIMITS } from '../vault/constants';
import type { Scope } from '../vault/schema';
import { utf8Length } from '../vault/bytes';
import { normalizeUrl } from './url';

export type FieldCode = 'REQUIRED' | 'TOO_LONG' | 'TOO_MANY' | 'INVALID' | 'UNSUPPORTED_HOST';
export interface FieldError {
  field: string;
  code: FieldCode;
}

export interface EntryFields {
  title: string;
  username: string;
  /** null => parola degismiyor (koru); metin => yeni parola */
  password: string | null;
  notes: string;
  tags: string[];
  scopes: Scope[];
}

const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const bytes = (s: string) => utf8Length(s);

/** Hem UI hem core ayni kurallari kullanir (UI yalniz kolaylik, yetki core'dadir). */
export function validateEntryFields(f: EntryFields, isNew: boolean): FieldError[] {
  const e: FieldError[] = [];
  const text = (field: string, v: string, min: number, max: number) => {
    if (typeof v !== 'string' || LONE.test(v)) return e.push({ field, code: 'INVALID' });
    const n = bytes(v);
    if (n < min) return e.push({ field, code: 'REQUIRED' });
    if (n > max) return e.push({ field, code: 'TOO_LONG' });
    return undefined;
  };
  text('title', f.title, 1, LIMITS.titleBytes);
  text('username', f.username, 0, LIMITS.usernameBytes);
  text('notes', f.notes, 0, LIMITS.notesBytes);
  if (f.password === null) {
    if (isNew) e.push({ field: 'password', code: 'REQUIRED' });
  } else {
    text('password', f.password, 1, LIMITS.passwordBytes); // bos parola acik kararla bile ayarlanamaz
  }
  if (!Array.isArray(f.tags) || f.tags.length > LIMITS.tags) e.push({ field: 'tags', code: 'TOO_MANY' });
  else f.tags.forEach((t, i) => text(`tags.${i}`, t, 1, LIMITS.tagBytes));
  if (!Array.isArray(f.scopes) || f.scopes.length < 1) e.push({ field: 'scopes', code: 'REQUIRED' });
  else if (f.scopes.length > LIMITS.scopes) e.push({ field: 'scopes', code: 'TOO_MANY' });
  else {
    f.scopes.forEach((s, i) => {
      const k = `scopes.${i}`;
      if (s.type === 'CORPORATE_INNOVA') return;
      const n = normalizeUrl(s.origin);
      if (!n.ok) return e.push({ field: k, code: n.reason === 'UNSUPPORTED_HOST' ? 'UNSUPPORTED_HOST' : 'INVALID' });
      if (n.url.origin !== s.origin) return e.push({ field: k, code: 'INVALID' });
      if (s.type === 'EXACT_PATH' && (!s.pathname.startsWith('/') || new URL(s.origin + s.pathname).pathname !== s.pathname)) {
        return e.push({ field: k, code: 'INVALID' });
      }
      if (s.usernameOverride !== undefined) text(`${k}.usernameOverride`, s.usernameOverride, 0, LIMITS.usernameBytes);
      return undefined;
    });
  }
  return e;
}

/** Kullanicinin yazdigi tam adresten (https://uygulama.ornek.com.tr/giris?x=1) kapsam uretir. Query/fragment atilir. */
export function scopeFromUrlText(kind: 'EXACT_ORIGIN' | 'EXACT_PATH', text: string, usernameOverride?: string): { ok: true; scope: Scope } | { ok: false; code: FieldCode } {
  const raw = text.trim();
  const n = normalizeUrl(raw.includes('://') ? raw : `https://${raw}`);
  if (!n.ok) return { ok: false, code: n.reason === 'UNSUPPORTED_HOST' ? 'UNSUPPORTED_HOST' : 'INVALID' };
  const base = kind === 'EXACT_ORIGIN' ? { type: 'EXACT_ORIGIN' as const, origin: n.url.origin } : { type: 'EXACT_PATH' as const, origin: n.url.origin, pathname: n.url.pathname };
  return { ok: true, scope: usernameOverride ? { ...base, usernameOverride } : base };
}

export function scopesEqual(a: readonly Scope[], b: readonly Scope[]): boolean {
  const key = (s: Scope) => (s.type === 'CORPORATE_INNOVA' ? 'C' : `${s.type}|${s.origin}|${s.type === 'EXACT_PATH' ? s.pathname : ''}|${s.usernameOverride ?? ''}`);
  const ka = a.map(key).sort();
  const kb = b.map(key).sort();
  return ka.length === kb.length && ka.every((x, i) => x === kb[i]);
}
