export const PROTOCOL_VERSION = 1;

/** Mesaj turu -> izinli gonderen sinifi ve payload bayt siniri. Content script yalniz CS_* turlerini gonderebilir. */
export const MESSAGE_SPECS = {
  CS_HELLO: { from: 'content', maxBytes: 256 },
  CS_FILL_REQUEST: { from: 'content', maxBytes: 4096 },
  CS_FILL_REDEEM: { from: 'content', maxBytes: 4096 },
  CS_FILL_RESULT: { from: 'content', maxBytes: 1024 },
  CS_CAPTURE: { from: 'content', maxBytes: 40000 },
  UI_PING: { from: 'ui', maxBytes: 256 },
  UI_SESSION_PROBE: { from: 'ui', maxBytes: 256 },
  UI_STATUS: { from: 'ui', maxBytes: 256 },
  UI_UNLOCK_BEGIN: { from: 'ui', maxBytes: 256 },
  UI_UNLOCK_COMPLETE: { from: 'ui', maxBytes: 512 },
  UI_LOCK: { from: 'ui', maxBytes: 256 },
  UI_TOUCH: { from: 'ui', maxBytes: 256 },
  UI_GUARD_PROBE: { from: 'ui', maxBytes: 256 },
  UI_SITE_INFO: { from: 'ui', maxBytes: 256 },
  UI_SITE_STATUS: { from: 'ui', maxBytes: 256 },
  UI_TRUST_ORIGIN: { from: 'ui', maxBytes: 512 },
  UI_SET_DEFAULT: { from: 'ui', maxBytes: 512 },
  UI_RESET_TRUST: { from: 'ui', maxBytes: 256 },
  UI_VAULT_STATE: { from: 'ui', maxBytes: 256 },
  UI_SETUP_BEGIN: { from: 'ui', maxBytes: 256 },
  UI_SETUP_COMPLETE: { from: 'ui', maxBytes: 512 },
  UI_ENTRY_LIST: { from: 'ui', maxBytes: 256 },
  UI_ENTRY_GET: { from: 'ui', maxBytes: 512 },
  UI_ENTRY_SAVE: { from: 'ui', maxBytes: 131072 },
  UI_ENTRY_DELETE: { from: 'ui', maxBytes: 512 },
  UI_ENTRY_REVEAL: { from: 'ui', maxBytes: 512 },
  UI_ENTRY_COPY: { from: 'ui', maxBytes: 512 },
  UI_SETTINGS_GET: { from: 'ui', maxBytes: 256 },
  UI_SETTINGS_SET: { from: 'ui', maxBytes: 512 },
  UI_TRUST_LIST: { from: 'ui', maxBytes: 256 },
  UI_TRUST_REMOVE: { from: 'ui', maxBytes: 1024 },
  UI_POLICY_INFO: { from: 'ui', maxBytes: 256 },
  UI_FILL_SELECTED: { from: 'ui', maxBytes: 512 },
  UI_CANDIDATE_LIST: { from: 'ui', maxBytes: 256 },
  UI_CANDIDATE_CONFIRM: { from: 'ui', maxBytes: 1024 },
  UI_CANDIDATE_DISMISS: { from: 'ui', maxBytes: 256 },
  UI_EXPORT_BEGIN: { from: 'ui', maxBytes: 256 },
  UI_EXPORT_COMPLETE: { from: 'ui', maxBytes: 512 },
  UI_IMPORT_BEGIN: { from: 'ui', maxBytes: 12_000_000 },
  UI_IMPORT_COMPLETE: { from: 'ui', maxBytes: 1024 },
  UI_REKEY_BEGIN: { from: 'ui', maxBytes: 256 },
  UI_REKEY_COMPLETE: { from: 'ui', maxBytes: 512 },
  UI_RECOVER_BEGIN: { from: 'ui', maxBytes: 256 },
  UI_RECOVER_COMPLETE: { from: 'ui', maxBytes: 512 },
  UI_RESET_BEGIN: { from: 'ui', maxBytes: 256 },
  UI_RESET_CONFIRM: { from: 'ui', maxBytes: 512 },
} as const;

export type MessageType = keyof typeof MESSAGE_SPECS;
export type SenderClass = 'content' | 'ui';

export interface Envelope {
  protocolVersion: number;
  requestId: string;
  type: MessageType;
  payload?: Record<string, unknown>;
}

export type Validation =
  | { ok: true; msg: Envelope }
  | { ok: false; code: 'INVALID_MESSAGE' | 'SENDER_NOT_ALLOWED' };

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;
const ALLOWED_KEYS = new Set(['protocolVersion', 'requestId', 'type', 'payload']);

export function validateMessage(raw: unknown, sender: SenderClass): Validation {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { ok: false, code: 'INVALID_MESSAGE' };
  const m = raw as Record<string, unknown>;
  if (Object.keys(m).some((k) => !ALLOWED_KEYS.has(k))) return { ok: false, code: 'INVALID_MESSAGE' };
  if (m['protocolVersion'] !== PROTOCOL_VERSION) return { ok: false, code: 'INVALID_MESSAGE' };
  if (typeof m['requestId'] !== 'string' || !REQUEST_ID.test(m['requestId'])) return { ok: false, code: 'INVALID_MESSAGE' };
  const type = m['type'];
  if (typeof type !== 'string' || !Object.hasOwn(MESSAGE_SPECS, type)) return { ok: false, code: 'INVALID_MESSAGE' };
  const spec = MESSAGE_SPECS[type as MessageType];
  if (spec.from !== sender) return { ok: false, code: 'SENDER_NOT_ALLOWED' };
  const payload = m['payload'];
  if (payload !== undefined && (typeof payload !== 'object' || payload === null || Array.isArray(payload))) {
    return { ok: false, code: 'INVALID_MESSAGE' };
  }
  if (new TextEncoder().encode(JSON.stringify(payload ?? {})).length > spec.maxBytes) {
    return { ok: false, code: 'INVALID_MESSAGE' };
  }
  if (type.startsWith('CS_') && !validateCsPayload(type, payload as Record<string, unknown> | undefined)) return { ok: false, code: 'INVALID_MESSAGE' };
  return { ok: true, msg: m as unknown as Envelope };
}

/** Icerik betigi payload'lari: kati sema (bilinmeyen/teknik anahtar, yanlis tip ve asiri uzunluk reddedilir). */
const STEPS = new Set(['both', 'username', 'password']);
function exact(o: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(o);
  return own.length === keys.length && keys.every((k) => Object.hasOwn(o, k));
}
const actionsOk = (a: unknown): boolean => Array.isArray(a) && a.length <= 4 && a.every((x) => typeof x === 'string' && x.length <= 2048);

export function validateCsPayload(type: string, payload: Record<string, unknown> | undefined): boolean {
  const pl = payload ?? {};
  switch (type) {
    case 'CS_HELLO': return Object.keys(pl).length === 0;
    case 'CS_FILL_REQUEST': return exact(pl, ['step', 'actions']) && typeof pl['step'] === 'string' && STEPS.has(pl['step']) && actionsOk(pl['actions']);
    case 'CS_FILL_REDEEM': return exact(pl, ['opId', 'actions']) && typeof pl['opId'] === 'string' && /^[0-9a-f]{32}$/.test(pl['opId']) && actionsOk(pl['actions']);
    case 'CS_CAPTURE': return exact(pl, ['kind', 'username', 'password']) && (pl['kind'] === 'LOGIN' || pl['kind'] === 'NEW') && typeof pl['username'] === 'string' && pl['username'].length <= 4096 && typeof pl['password'] === 'string' && pl['password'].length >= 1 && pl['password'].length <= 16384;
    case 'CS_FILL_RESULT': return exact(pl, ['opId', 'filled', 'code']) && typeof pl['opId'] === 'string' && /^[0-9a-f]{32}$/.test(pl['opId']) && Number.isInteger(pl['filled']) && (pl['filled'] as number) >= 0 && (pl['filled'] as number) <= 2 && typeof pl['code'] === 'string' && pl['code'].length <= 32;
    default: return true;
  }
}

export function newRequestId(): string {
  return crypto.randomUUID();
}
