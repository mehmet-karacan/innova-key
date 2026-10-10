import { type EntryFields, type FieldError, scopesEqual, validateEntryFields } from '../domain/entry-form';
import { VaultError } from '../vault/errors';
import type { Session, VaultService } from '../vault/service';
import type { Entry, Scope } from '../vault/schema';

export interface EntrySummary {
  id: string;
  title: string;
  username: string;
  tags: string[];
  scopes: Scope[];
  autoFillEnabled: boolean;
  scopeRevision: number;
  updatedAt: string;
  hasPassword: boolean;
}
export interface EntryDetail extends EntrySummary {
  notes: string;
  createdAt: string;
}

export type PasswordInput = { mode: 'keep' } | { mode: 'set'; value: string };

export interface EntryInput {
  /** Yoksa yeni kayit */
  id?: string;
  title: string;
  username: string;
  notes: string;
  tags: string[];
  scopes: Scope[];
  autoFillEnabled: boolean;
  password: PasswordInput;
  /** Duzenleme baslarken goruntulenen updatedAt: eszamanli duzenleme CONFLICT verir */
  expectedUpdatedAt?: string;
}

/** Dogrulama hatasi: alan bazli sabit kodlar (kayit icerigi veya parola icermez). */
export class EntryValidationError extends Error {
  constructor(readonly errors: FieldError[]) {
    super('INVALID_ENTRY');
    this.name = 'EntryValidationError';
  }
}

const summary = (e: Entry): EntrySummary => ({
  id: e.id, title: e.title, username: e.username, tags: [...e.tags], scopes: e.scopes.map((s) => ({ ...s })),
  autoFillEnabled: e.autoFillEnabled, scopeRevision: e.scopeRevision, updatedAt: e.updatedAt, hasPassword: e.password.length > 0,
});
const detail = (e: Entry): EntryDetail => ({ ...summary(e), notes: e.notes, createdAt: e.createdAt });

/** Parola ve not icermeyen liste (arama/etiket UI'da yalniz bellekte, kilitte temizlenir). */
export async function listEntries(svc: VaultService, s: Session, guard?: () => boolean | Promise<boolean>): Promise<{ entries: EntrySummary[]; revision: number }> {
  const { payload, revision } = await svc.read(s, guard);
  return { entries: payload.entries.map(summary), revision };
}

export async function getEntry(svc: VaultService, s: Session, id: string, guard?: () => boolean | Promise<boolean>): Promise<EntryDetail | null> {
  const { payload } = await svc.read(s, guard);
  const e = payload.entries.find((x) => x.id === id);
  return e ? detail(e) : null;
}

/** Yalniz taze dogrulama sonrasi (cagiran worker `fresh:true` guard'i uygular) parolayi dondurur. */
export async function revealPassword(svc: VaultService, s: Session, id: string, guard?: () => boolean | Promise<boolean>): Promise<string | null> {
  const { payload } = await svc.read(s, guard);
  return payload.entries.find((x) => x.id === id)?.password ?? null;
}

export async function saveEntry(
  svc: VaultService, s: Session, input: EntryInput, opts: { opId: string; guard?: () => boolean | Promise<boolean>; now?: () => Date },
): Promise<{ id: string; created: boolean }> {
  const isNew = input.id === undefined;
  const fields: EntryFields = {
    title: input.title, username: input.username, notes: input.notes, tags: input.tags, scopes: input.scopes,
    password: input.password.mode === 'set' ? input.password.value : null,
  };
  const errs = validateEntryFields(fields, isNew);
  if (errs.length) throw new EntryValidationError(errs);

  const id = input.id ?? crypto.randomUUID();
  const now = (opts.now?.() ?? new Date()).toISOString();
  await svc.mutate(s, (p) => {
    const idx = p.entries.findIndex((e) => e.id === id);
    if (isNew) {
      if (idx >= 0) throw new VaultError('CONFLICT');
      const e: Entry = {
        id, title: input.title, username: input.username,
        password: input.password.mode === 'set' ? input.password.value : '',
        scopes: input.scopes, scopeRevision: 1, autoFillEnabled: input.autoFillEnabled, notes: input.notes, tags: input.tags,
        createdAt: now, updatedAt: now,
      };
      return { ...p, entries: [...p.entries, e] };
    }
    const cur = p.entries[idx];
    if (!cur) throw new VaultError('NOT_FOUND'); // kayit yok (baska yerde silinmis)
    if (input.expectedUpdatedAt !== undefined && cur.updatedAt !== input.expectedUpdatedAt) throw new VaultError('CONFLICT');
    const next: Entry = {
      ...cur,
      title: input.title, username: input.username, notes: input.notes, tags: input.tags, autoFillEnabled: input.autoFillEnabled,
      scopes: input.scopes,
      // kapsam veya username istisnasi degisince guven/varsayilan baglari gecersizlesir; normal parola guncellemesi bunu degistirmez
      scopeRevision: scopesEqual(cur.scopes, input.scopes) ? cur.scopeRevision : cur.scopeRevision + 1,
      password: input.password.mode === 'set' ? input.password.value : cur.password, // 'keep' => dokunma
      updatedAt: now,
    };
    return { ...p, entries: p.entries.map((e, i) => (i === idx ? next : e)) };
  }, { opId: opts.opId, ...(opts.guard ? { guard: opts.guard } : {}) });
  return { id, created: isNew };
}

export async function deleteEntry(svc: VaultService, s: Session, id: string, opts: { opId: string; guard?: () => boolean | Promise<boolean> }): Promise<void> {
  await svc.mutate(s, (p) => {
    if (!p.entries.some((e) => e.id === id)) throw new VaultError('NOT_FOUND');
    return { ...p, entries: p.entries.filter((e) => e.id !== id) };
  }, opts);
}

export async function setAutoFillPreference(svc: VaultService, s: Session, enabled: boolean, opts: { opId: string; guard?: () => boolean | Promise<boolean> }): Promise<void> {
  await svc.mutate(s, (p) => ({ ...p, preferences: { ...p.preferences, autoFillEnabled: enabled } }), opts);
}

// ---- Mesaj gövdesi yapisal dogrulamasi (UI yalniz kolaylik; core guvenmez) ----
const plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const onlyKeys = (o: Record<string, unknown>, keys: readonly string[], optional: readonly string[] = []) =>
  Object.keys(o).every((k) => keys.includes(k) || optional.includes(k)) && keys.every((k) => Object.hasOwn(o, k));

function parseScope(v: unknown): Scope | null {
  if (!plain(v)) return null;
  if (v['type'] === 'CORPORATE_INNOVA') return onlyKeys(v, ['type']) ? { type: 'CORPORATE_INNOVA' } : null;
  const ov = v['usernameOverride'];
  if (ov !== undefined && typeof ov !== 'string') return null;
  if (v['type'] === 'EXACT_ORIGIN') {
    if (!onlyKeys(v, ['type', 'origin'], ['usernameOverride']) || typeof v['origin'] !== 'string') return null;
    return { type: 'EXACT_ORIGIN', origin: v['origin'], ...(ov === undefined ? {} : { usernameOverride: ov }) };
  }
  if (v['type'] === 'EXACT_PATH') {
    if (!onlyKeys(v, ['type', 'origin', 'pathname'], ['usernameOverride']) || typeof v['origin'] !== 'string' || typeof v['pathname'] !== 'string') return null;
    return { type: 'EXACT_PATH', origin: v['origin'], pathname: v['pathname'], ...(ov === undefined ? {} : { usernameOverride: ov }) };
  }
  return null;
}

/** Bilinen alanlardan yeniden olusturur; bilinmeyen alan veya yanlis tip => null (INVALID_MESSAGE). */
export function parseEntryInput(raw: unknown): EntryInput | null {
  if (!plain(raw)) return null;
  if (!onlyKeys(raw, ['title', 'username', 'notes', 'tags', 'scopes', 'autoFillEnabled', 'password'], ['id', 'expectedUpdatedAt'])) return null;
  const { title, username, notes, tags, scopes, autoFillEnabled, password, id, expectedUpdatedAt } = raw;
  if (typeof title !== 'string' || typeof username !== 'string' || typeof notes !== 'string' || typeof autoFillEnabled !== 'boolean') return null;
  if (!Array.isArray(tags) || !tags.every((t) => typeof t === 'string') || !Array.isArray(scopes)) return null;
  const sc = scopes.map(parseScope);
  if (sc.some((s) => s === null)) return null;
  if (!plain(password)) return null;
  let pw: PasswordInput;
  if (password['mode'] === 'keep' && onlyKeys(password, ['mode'])) pw = { mode: 'keep' };
  else if (password['mode'] === 'set' && onlyKeys(password, ['mode', 'value']) && typeof password['value'] === 'string') pw = { mode: 'set', value: password['value'] };
  else return null;
  if (id !== undefined && (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id))) return null;
  if (expectedUpdatedAt !== undefined && typeof expectedUpdatedAt !== 'string') return null;
  return {
    title, username, notes, tags: tags as string[], scopes: sc as Scope[], autoFillEnabled, password: pw,
    ...(id !== undefined ? { id } : {}), ...(expectedUpdatedAt !== undefined ? { expectedUpdatedAt } : {}),
  };
}

/** Onaylanan yakalama: kaynak origin'e EXACT_ORIGIN kapsamli yeni kayit. */
export async function addCapturedEntry(
  svc: VaultService, s: Session, a: { origin: string; username: string; password: string; title: string }, opts: { opId: string; guard?: () => boolean | Promise<boolean>; now?: () => Date },
): Promise<{ id: string }> {
  const r = await saveEntry(svc, s, {
    title: a.title, username: a.username, notes: '', tags: [], autoFillEnabled: true,
    scopes: [{ type: 'EXACT_ORIGIN', origin: a.origin }], password: { mode: 'set', value: a.password },
  }, opts);
  return { id: r.id };
}

/** Onaylanan guncelleme: yalniz parola ve updatedAt degisir; kapsam/kullanici adi/scopeRevision ayni kalir. */
export async function setEntryPassword(
  svc: VaultService, s: Session, entryId: string, password: string, opts: { opId: string; guard?: () => boolean | Promise<boolean>; now?: () => Date },
): Promise<void> {
  const errs = validateEntryFields({ title: 'x', username: '', password, notes: '', tags: [], scopes: [{ type: 'CORPORATE_INNOVA' }] }, false);
  if (errs.some((x) => x.field === 'password')) throw new EntryValidationError(errs);
  const now = (opts.now?.() ?? new Date()).toISOString();
  await svc.mutate(s, (p) => {
    const cur = p.entries.find((x) => x.id === entryId);
    if (!cur) throw new VaultError('NOT_FOUND');
    return { ...p, entries: p.entries.map((x) => (x.id === entryId ? { ...x, password, updatedAt: now } : x)) };
  }, { opId: opts.opId, ...(opts.guard ? { guard: opts.guard } : {}) });
}
