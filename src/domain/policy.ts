import { MIN_LIMITS, type Limits } from '../core/session';
import { normalizeUrl } from './url';

/** §13: kurumsal politika. Yalniz kisitlayici yonde birlesim; bozuk deger bos politika sanilmaz (fail-closed). */
export interface Policy {
  disabled: boolean;
  allowAutoFill: boolean;
  approvedAutoFillOrigins: string[];
  blockedOrigins: string[];
  allowExternalSites: boolean;
  maxUnlockedSeconds: number;
  idleLockSeconds: number;
  allowEncryptedExport: boolean;
  allowClipboardCopy: boolean;
}

export const DEFAULT_POLICY: Policy = {
  disabled: false,
  allowAutoFill: true,
  approvedAutoFillOrigins: [],
  blockedOrigins: [],
  allowExternalSites: true,
  maxUnlockedSeconds: 900,
  idleLockSeconds: 300,
  allowEncryptedExport: true,
  allowClipboardCopy: false,
};

/** Bozuk/okunamayan politika: her sey kapali (kasa silinmez). */
export const RESTRICTIVE_POLICY: Policy = {
  disabled: true,
  allowAutoFill: false,
  approvedAutoFillOrigins: [],
  blockedOrigins: [],
  allowExternalSites: false,
  maxUnlockedSeconds: MIN_LIMITS.absoluteSeconds,
  idleLockSeconds: MIN_LIMITS.idleSeconds,
  allowEncryptedExport: false,
  allowClipboardCopy: false,
};

export type PolicyStatus = 'NONE' | 'OK' | 'INVALID' | 'UNREADABLE';

export interface PolicyState {
  status: PolicyStatus;
  policy: Policy;
  /** Sabit hata kodlari (deger icermez). */
  errors: string[];
  /** true => yeni sir islemleri durur (fail-closed). */
  blocked: boolean;
}

const MAX_ORIGINS = 1000;
const KEYS = Object.keys(DEFAULT_POLICY);

function originList(v: unknown, field: string, errors: string[]): string[] {
  if (!Array.isArray(v) || v.length > MAX_ORIGINS) {
    errors.push(`${field}:TYPE`);
    return [];
  }
  const out: string[] = [];
  for (const o of v) {
    // Yalniz tam HTTPS origin: wildcard, path, query, userinfo yok; canonical biçim (origin === girdi)
    const n = typeof o === 'string' && !o.includes('*') ? normalizeUrl(o) : null;
    if (!n || !n.ok || n.url.origin !== o) {
      errors.push(`${field}:ORIGIN`);
      continue;
    }
    out.push(o);
  }
  return out;
}

function seconds(v: unknown, field: string, min: number, max: number, errors: string[]): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min) {
    errors.push(`${field}:RANGE`); // alt sinirin altinda: permissive varsayilana cekilmez, yapilandirma hatasi
    return min;
  }
  return Math.min(v, max); // ust sinirin ustu yalniz kirpilir
}

/** raw: storage.managed.get() sonucu (undefined/{} => politika yok). */
export function parsePolicy(raw: unknown): PolicyState {
  if (raw === undefined || raw === null) return { status: 'NONE', policy: { ...DEFAULT_POLICY }, errors: [], blocked: false };
  if (typeof raw !== 'object' || Array.isArray(raw)) return invalid(['ROOT:TYPE']);
  const r = raw as Record<string, unknown>;
  const present = Object.keys(r);
  if (present.length === 0) return { status: 'NONE', policy: { ...DEFAULT_POLICY }, errors: [], blocked: false };

  const errors: string[] = [];
  for (const k of present) if (!KEYS.includes(k)) errors.push(`${k}:UNKNOWN`);
  const p: Policy = { ...DEFAULT_POLICY, approvedAutoFillOrigins: [], blockedOrigins: [] };
  const bool = (k: 'disabled' | 'allowAutoFill' | 'allowExternalSites' | 'allowEncryptedExport' | 'allowClipboardCopy') => {
    if (!Object.hasOwn(r, k)) return;
    if (typeof r[k] !== 'boolean') errors.push(`${k}:TYPE`);
    else p[k] = r[k] as boolean;
  };
  bool('disabled'); bool('allowAutoFill'); bool('allowExternalSites'); bool('allowEncryptedExport'); bool('allowClipboardCopy');
  if (Object.hasOwn(r, 'approvedAutoFillOrigins')) p.approvedAutoFillOrigins = originList(r['approvedAutoFillOrigins'], 'approvedAutoFillOrigins', errors);
  if (Object.hasOwn(r, 'blockedOrigins')) p.blockedOrigins = originList(r['blockedOrigins'], 'blockedOrigins', errors);
  if (Object.hasOwn(r, 'maxUnlockedSeconds')) p.maxUnlockedSeconds = seconds(r['maxUnlockedSeconds'], 'maxUnlockedSeconds', MIN_LIMITS.absoluteSeconds, 900, errors);
  if (Object.hasOwn(r, 'idleLockSeconds')) p.idleLockSeconds = seconds(r['idleLockSeconds'], 'idleLockSeconds', MIN_LIMITS.idleSeconds, 300, errors);

  return errors.length ? invalid(errors) : { status: 'OK', policy: p, errors: [], blocked: false };
}

function invalid(errors: string[]): PolicyState {
  return { status: 'INVALID', policy: { ...RESTRICTIVE_POLICY }, errors, blocked: true };
}

export function unreadablePolicy(): PolicyState {
  return { status: 'UNREADABLE', policy: { ...RESTRICTIVE_POLICY }, errors: ['READ:ERROR'], blocked: true };
}

/** Sir islemleri icin sert kapi: kill switch veya yapilandirma hatasi. */
export const secretOpsBlocked = (s: PolicyState): boolean => s.blocked || s.policy.disabled;

/** Politikanin oturum sureleri uzerindeki kisitlari (kullanici ile en kisa kazanir: resolveLimits). */
export function policyLimits(s: PolicyState): Partial<Limits> {
  return { idleSeconds: s.policy.idleLockSeconds, absoluteSeconds: s.policy.maxUnlockedSeconds };
}

/** Yeni politika eskisinden herhangi bir yonde daha siki mi? (canli degisimde oturum/token gecersizlenir) */
export function isStricter(prev: PolicyState, next: PolicyState): boolean {
  if (!secretOpsBlocked(prev) && secretOpsBlocked(next)) return true;
  const a = prev.policy;
  const b = next.policy;
  if (a.allowAutoFill && !b.allowAutoFill) return true;
  if (a.allowExternalSites && !b.allowExternalSites) return true;
  if (a.allowEncryptedExport && !b.allowEncryptedExport) return true;
  if (a.allowClipboardCopy && !b.allowClipboardCopy) return true;
  if (b.maxUnlockedSeconds < a.maxUnlockedSeconds || b.idleLockSeconds < a.idleLockSeconds) return true;
  if (b.blockedOrigins.some((o) => !a.blockedOrigins.includes(o))) return true;
  if (a.approvedAutoFillOrigins.some((o) => !b.approvedAutoFillOrigins.includes(o))) return true;
  return false;
}
