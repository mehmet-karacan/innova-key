import { b64decStrict, b64enc } from '../vault/bytes';
import { newRequestId, PROTOCOL_VERSION } from '../shared/protocol';
import { KdfCancelled, type KdfRunner } from './kdf-runner';

type Reply = { ok: boolean; code?: string; [k: string]: unknown };

export function send(type: string, payload?: Record<string, unknown>): Promise<Reply> {
  return chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type, ...(payload ? { payload } : {}) });
}

export type UnlockOutcome =
  | { ok: true; epochId: string }
  | { ok: false; code: string };

/**
 * Tam sekmeli UI akisi: BEGIN -> (UI worker'inda Argon2id) -> COMPLETE. Ana parola core'a gonderilmez; yalniz KEK.
 * Kilit olursa runner iptal edilir ve worker sonlandirilir.
 */
export async function unlockFlow(runner: KdfRunner, password: string, mode: 'unlock' | 'reauth' = 'unlock'): Promise<UnlockOutcome> {
  const begin = await send('UI_UNLOCK_BEGIN', { mode });
  if (!begin.ok) return { ok: false, code: String(begin.code ?? 'INTERNAL') };
  let kek: Uint8Array | null = null;
  try {
    kek = await runner.derive(password.normalize('NFC'), b64decStrict(String(begin['salt'])));
    const done = await send('UI_UNLOCK_COMPLETE', { attemptId: String(begin['attemptId']), kek: b64enc(kek) });
    return done.ok ? { ok: true, epochId: String(done['epochId']) } : { ok: false, code: String(done.code ?? 'INTERNAL') };
  } catch (e) {
    return { ok: false, code: e instanceof KdfCancelled ? 'CANCELLED' : 'KDF_FAILED' };
  } finally {
    kek?.fill(0);
  }
}

/** Core'dan gelen kilit bildirimi: yalniz kendi core worker'indan kabul edilir. */
export function onCoreLocked(handler: (reason: string) => void): void {
  chrome.runtime.onMessage.addListener((raw, sender) => {
    const m = raw as { type?: string; payload?: { reason?: string } } | null;
    if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('core.js')) return;
    if (m?.type === 'CORE_LOCKED') handler(String(m.payload?.reason ?? 'UNKNOWN'));
  });
}
