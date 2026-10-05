import { newRequestId, PROTOCOL_VERSION, type SenderClass, validateMessage } from '../shared/protocol';
import { VaultRepository } from '../vault/repository';
import { ALARM_NAME, chromePlatform, loadLimits } from './platform-chrome';
import { SessionManager } from './session';
import { UnlockService } from './unlock';

// Baslatma bitmeden sir istekleri kabul edilmez (A056): her isleyici `ready`yi bekler, bootstrap basarisizsa fail-closed.
const sessions = new SessionManager(chromePlatform, {
  limits: loadLimits,
  onLock: async (reason) => {
    // Acik UI'lari kilit ekranina cekmek icin yayin; alici yoksa hata normaldir. Sir tasimaz.
    await chrome.runtime
      .sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type: 'CORE_LOCKED', payload: { reason } })
      .catch(() => undefined);
  },
});
const ready = sessions.bootstrap();
let repoPromise: Promise<VaultRepository> | null = null;
const getRepo = () => (repoPromise ??= VaultRepository.open());
const unlockService = async () => new UnlockService(await getRepo(), sessions);

function classifySender(s: chrome.runtime.MessageSender): SenderClass | null {
  if (s.id !== chrome.runtime.id) return null;
  const base = chrome.runtime.getURL('');
  if (s.url?.startsWith(base)) return 'ui';
  if (s.tab && s.documentId && s.url?.startsWith('https://')) return 'content';
  return null;
}

// Olay dinleyicileri senkron kaydedilir (MV3 worker yeniden basladiginda kacirilmasin).
chrome.idle.onStateChanged.addListener((state) => void ready.then(() => sessions.onOsIdle(state)));
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM_NAME) void ready.then(() => sessions.enforce());
});
// Tarayici acilisi, guncelleme ve reload: oturum zaten silinir; ayrica acikca temizle.
chrome.runtime.onStartup.addListener(() => void ready.then(() => sessions.lock('STARTUP')));
chrome.runtime.onInstalled.addListener(() => void ready.then(() => sessions.lock('STARTUP')));

const str = (v: unknown): string | null => (typeof v === 'string' && v.length <= 256 ? v : null);

chrome.runtime.onMessage.addListener((raw, sender, sendResponse) => {
  const cls = classifySender(sender);
  if (!cls) {
    sendResponse({ ok: false, code: 'SENDER_NOT_ALLOWED' });
    return false;
  }
  const v = validateMessage(raw, cls);
  if (!v.ok) {
    sendResponse({ ok: false, code: v.code });
    return false;
  }
  const { msg } = v;
  const uiId = sender.documentId ?? sender.url ?? 'ui';
  const payload = (msg.payload ?? {}) as Record<string, unknown>;

  const respond = (p: Promise<unknown>) => {
    p.then(
      (r) => sendResponse({ requestId: msg.requestId, ...(r as object) }),
      () => sendResponse({ requestId: msg.requestId, ok: false, code: 'INTERNAL' }),
    );
    return true;
  };

  switch (msg.type) {
    case 'UI_PING':
      sendResponse({ ok: true, requestId: msg.requestId });
      return false;
    case 'UI_SESSION_PROBE':
      return respond(
        (async () => {
          await chrome.storage.session.set({ probe: 'w01-ok' });
          return { ok: true, probe: (await chrome.storage.session.get('probe'))['probe'] };
        })(),
      );
    case 'CS_HELLO':
      // documentId gonderenden tarayici tarafindan verilir; payload'dan okunmaz.
      sendResponse({ ok: true, requestId: msg.requestId, documentId: sender.documentId });
      return false;
    case 'UI_STATUS':
      return respond(ready.then(() => sessions.status()).then((s) => ({ ok: true, ...s })));
    case 'UI_UNLOCK_BEGIN':
      return respond(
        ready.then(async () => {
          const mode = payload['mode'] === 'reauth' ? 'reauth' : 'unlock';
          return unlockService().then((u) => u.begin(uiId, mode));
        }),
      );
    case 'UI_UNLOCK_COMPLETE': {
      const attemptId = str(payload['attemptId']);
      const kek = str(payload['kek']);
      if (!attemptId || !kek) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(ready.then(() => unlockService()).then((u) => u.complete(attemptId, kek)));
    }
    case 'UI_LOCK':
      return respond(ready.then(() => sessions.lock('MANUAL')).then(() => ({ ok: true })));
    case 'UI_TOUCH': {
      const epochId = str(payload['epochId']);
      if (!epochId) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(ready.then(() => sessions.touch(epochId)).then((g) => (g.ok ? { ok: true } : { ok: false, code: g.code })));
    }
    case 'UI_GUARD_PROBE':
      // Sir donmez: yalniz kapinin sonucu (core guard testleri ve UI durum gosterimi icin).
      return respond(
        ready
          .then(() => sessions.guard({ ...(str(payload['epochId']) ? { epochId: str(payload['epochId'])! } : {}), fresh: payload['fresh'] === true }))
          .then((g) => (g.ok ? { ok: true } : { ok: false, code: g.code })),
      );
    default:
      sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
      return false;
  }
});
