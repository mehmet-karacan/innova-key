import { LIMITS } from './constants';
import { utf8, utf8DecodeStrict, utf8Length } from './bytes';
import { VaultError } from './errors';

export type Scope =
  | { type: 'EXACT_ORIGIN'; origin: string; usernameOverride?: string }
  | { type: 'EXACT_PATH'; origin: string; pathname: string; usernameOverride?: string }
  | { type: 'CORPORATE_INNOVA' };

export interface Entry {
  id: string;
  title: string;
  username: string;
  password: string;
  scopes: Scope[];
  scopeRevision: number;
  autoFillEnabled: boolean;
  notes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Payload {
  schemaVersion: 1;
  entries: Entry[];
  preferences: { autoFillEnabled: boolean };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

const bad = (): never => {
  throw new VaultError('INVALID_VAULT');
};

type Obj = Record<string, unknown>;

function obj(v: unknown, keys: readonly string[], optional: readonly string[] = []): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return bad();
  const o = v as Obj;
  const own = Object.keys(o);
  const allowed = new Set([...keys, ...optional]);
  if (own.some((k) => !allowed.has(k))) return bad(); // bilinmeyen / __proto__ / constructor anahtarlari
  if (keys.some((k) => !Object.hasOwn(o, k))) return bad();
  return o;
}

function text(v: unknown, minBytes: number, maxBytes: number): string {
  if (typeof v !== 'string' || LONE_SURROGATE.test(v)) return bad();
  const n = utf8Length(v);
  if (n < minBytes || n > maxBytes) return bad();
  return v;
}

function posInt(v: unknown): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 1 || v > 0xffffffff || Object.is(v, -0)) return bad();
  return v;
}

function timestamp(v: unknown): string {
  if (typeof v !== 'string' || !ISO_UTC.test(v) || Number.isNaN(Date.parse(v))) return bad();
  return v;
}

function httpsOrigin(v: unknown): string {
  if (typeof v !== 'string') return bad();
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return bad();
  }
  if (u.protocol !== 'https:' || u.origin !== v || u.username || u.password) return bad();
  // WHATWG ayristirici host'ta '*' gibi karakterleri kabul eder; joker kapsam kaydedilemesin
  if (!/^[a-z0-9.\-[\]:]+$/.test(u.hostname) || u.hostname.endsWith('.')) return bad();
  return v;
}

function scope(v: unknown): Scope {
  const o0 = obj(v, ['type'], ['origin', 'pathname', 'usernameOverride']);
  const t = o0['type'];
  if (t === 'CORPORATE_INNOVA') {
    obj(v, ['type']);
    return { type: 'CORPORATE_INNOVA' };
  }
  const override = Object.hasOwn(o0, 'usernameOverride') ? text(o0['usernameOverride'], 0, LIMITS.usernameBytes) : undefined;
  if (t === 'EXACT_ORIGIN') {
    obj(v, ['type', 'origin'], ['usernameOverride']);
    const s: Scope = { type: 'EXACT_ORIGIN', origin: httpsOrigin(o0['origin']) };
    if (override !== undefined) s.usernameOverride = override;
    return s;
  }
  if (t === 'EXACT_PATH') {
    obj(v, ['type', 'origin', 'pathname'], ['usernameOverride']);
    const origin = httpsOrigin(o0['origin']);
    const p = o0['pathname'];
    // Query/fragment kural parcasi degildir; pathname URL ayristiricisinin urettigi biciminde olmali.
    if (typeof p !== 'string' || !p.startsWith('/') || new URL(origin + p).pathname !== p) return bad();
    const s: Scope = { type: 'EXACT_PATH', origin, pathname: p };
    if (override !== undefined) s.usernameOverride = override;
    return s;
  }
  return bad();
}

const ENTRY_KEYS = [
  'id', 'title', 'username', 'password', 'scopes', 'scopeRevision', 'autoFillEnabled',
  'notes', 'tags', 'createdAt', 'updatedAt',
] as const;

function entry(v: unknown): Entry {
  const o = obj(v, ENTRY_KEYS);
  const id = o['id'];
  if (typeof id !== 'string' || !UUID.test(id)) return bad();
  const scopesRaw = o['scopes'];
  if (!Array.isArray(scopesRaw) || scopesRaw.length < 1 || scopesRaw.length > LIMITS.scopes) return bad();
  const tagsRaw = o['tags'];
  if (!Array.isArray(tagsRaw) || tagsRaw.length > LIMITS.tags) return bad();
  if (typeof o['autoFillEnabled'] !== 'boolean') return bad();
  return {
    id,
    title: text(o['title'], 1, LIMITS.titleBytes),
    username: text(o['username'], 0, LIMITS.usernameBytes),
    password: text(o['password'], 0, LIMITS.passwordBytes), // normalize/trim edilmez
    scopes: scopesRaw.map(scope),
    scopeRevision: posInt(o['scopeRevision']),
    autoFillEnabled: o['autoFillEnabled'],
    notes: text(o['notes'], 0, LIMITS.notesBytes),
    tags: tagsRaw.map((t) => text(t, 1, LIMITS.tagBytes)),
    createdAt: timestamp(o['createdAt']),
    updatedAt: timestamp(o['updatedAt']),
  };
}

/** Bilinen alanlardan yeniden olusturur; saldirgan nesne dogrudan kullanilmaz. */
export function validatePayload(v: unknown): Payload {
  const o = obj(v, ['schemaVersion', 'entries', 'preferences']);
  if (o['schemaVersion'] !== 1) throw new VaultError('UNSUPPORTED_FORMAT');
  const raw = o['entries'];
  if (!Array.isArray(raw)) return bad();
  if (raw.length > LIMITS.entries) throw new VaultError('LIMIT');
  const prefs = obj(o['preferences'], ['autoFillEnabled']);
  if (typeof prefs['autoFillEnabled'] !== 'boolean') return bad();
  const entries = raw.map(entry);
  if (new Set(entries.map((e) => e.id)).size !== entries.length) return bad();
  return { schemaVersion: 1, entries, preferences: { autoFillEnabled: prefs['autoFillEnabled'] } };
}

function canonicalEntry(e: Entry): Entry {
  return {
    id: e.id, title: e.title, username: e.username, password: e.password,
    scopes: e.scopes.map((s): Scope => {
      if (s.type === 'CORPORATE_INNOVA') return { type: 'CORPORATE_INNOVA' };
      const base = s.type === 'EXACT_ORIGIN' ? { type: s.type, origin: s.origin } : { type: s.type, origin: s.origin, pathname: s.pathname };
      return (s.usernameOverride === undefined ? base : { ...base, usernameOverride: s.usernameOverride }) as Scope;
    }),
    scopeRevision: e.scopeRevision, autoFillEnabled: e.autoFillEnabled, notes: e.notes, tags: [...e.tags],
    createdAt: e.createdAt, updatedAt: e.updatedAt,
  };
}

/** Dogrular ve sabit alan sirasiyla UTF-8 bayt uretir. 4 MiB toplam siniri burada uygulanir. */
export function encodePayload(p: unknown): Uint8Array {
  const v = validatePayload(p);
  const bytes = utf8(
    JSON.stringify({ schemaVersion: 1, entries: v.entries.map(canonicalEntry), preferences: { autoFillEnabled: v.preferences.autoFillEnabled } }),
  );
  if (bytes.length > LIMITS.payloadBytes) throw new VaultError('TOO_LARGE');
  return bytes;
}

export function decodePayload(bytes: Uint8Array): Payload {
  if (bytes.length > LIMITS.payloadBytes) throw new VaultError('TOO_LARGE');
  const t = utf8DecodeStrict(bytes);
  if (t.charCodeAt(0) === 0xfeff) return bad();
  let j: unknown;
  try {
    j = JSON.parse(t);
  } catch {
    return bad();
  }
  return validatePayload(j);
}

export function emptyPayload(): Payload {
  return { schemaVersion: 1, entries: [], preferences: { autoFillEnabled: true } };
}
