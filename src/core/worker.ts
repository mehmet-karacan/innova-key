import { type SenderClass, validateMessage } from '../shared/protocol';

// Oturum verisi icerik betigine acilmaz: yalnizca guvenilir uzanti baglamlari.
void chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });

function classifySender(s: chrome.runtime.MessageSender): SenderClass | null {
  if (s.id !== chrome.runtime.id) return null;
  const base = chrome.runtime.getURL('');
  if (s.url?.startsWith(base)) return 'ui';
  if (s.tab && s.documentId && s.url?.startsWith('https://')) return 'content';
  return null;
}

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

  switch (v.msg.type) {
    case 'UI_PING':
      sendResponse({ ok: true, requestId: v.msg.requestId });
      return false;
    case 'UI_SESSION_PROBE':
      void (async () => {
        await chrome.storage.session.set({ probe: 'w01-ok' });
        const got = await chrome.storage.session.get('probe');
        sendResponse({ ok: true, requestId: v.msg.requestId, probe: got['probe'] });
      })();
      return true;
    case 'CS_HELLO':
      // documentId gonderenden tarayici tarafindan verilir; payload'dan okunmaz.
      sendResponse({ ok: true, requestId: v.msg.requestId, documentId: sender.documentId });
      return false;
    default:
      sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
      return false;
  }
});
