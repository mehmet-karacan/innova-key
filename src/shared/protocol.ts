export const PROTOCOL_VERSION = 1;

/** Mesaj turu -> izinli gonderen sinifi ve payload bayt siniri. Content script yalniz CS_* turlerini gonderebilir. */
export const MESSAGE_SPECS = {
  CS_HELLO: { from: 'content', maxBytes: 256 },
  CS_FILL_RESULT: { from: 'content', maxBytes: 1024 },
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
  return { ok: true, msg: m as unknown as Envelope };
}

export function newRequestId(): string {
  return crypto.randomUUID();
}
