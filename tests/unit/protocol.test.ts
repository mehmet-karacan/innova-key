import { describe, expect, it } from 'vitest';
import { PROTOCOL_VERSION, validateMessage } from '../../src/shared/protocol';

const ok = { protocolVersion: PROTOCOL_VERSION, requestId: 'abcdef12-3456', type: 'UI_PING' };

describe('protokol dogrulayici', () => {
  it('gecerli UI mesajini kabul eder', () => {
    expect(validateMessage(ok, 'ui').ok).toBe(true);
  });

  it('content script UI mesaji gonderemez; UI content mesaji gonderemez', () => {
    expect(validateMessage(ok, 'content')).toEqual({ ok: false, code: 'SENDER_NOT_ALLOWED' });
    expect(validateMessage({ ...ok, type: 'CS_HELLO' }, 'ui')).toEqual({ ok: false, code: 'SENDER_NOT_ALLOWED' });
  });

  it.each([
    ['null', null], ['dizi', []], ['metin', 'x'],
    ['yanlis surum', { ...ok, protocolVersion: 2 }],
    ['kisa requestId', { ...ok, requestId: 'a' }],
    ['bilinmeyen tur', { ...ok, type: 'EXPORT_VAULT' }],
    ['prototype turu', { ...ok, type: 'toString' }],
    ['fazla alan', { ...ok, extra: 1 }],
    ['payload dizi', { ...ok, payload: [] }],
    ['payload cok buyuk', { ...ok, payload: { x: 'a'.repeat(300) } }],
  ])('%s reddedilir', (_n, msg) => {
    expect(validateMessage(msg, 'ui').ok).toBe(false);
  });

  it('kasa listesi/unlock/export gibi turler protokolde hic yok', () => {
    for (const t of ['LIST_ENTRIES', 'UNLOCK', 'EXPORT', 'REKEY', 'SET_POLICY']) {
      expect(validateMessage({ ...ok, type: t }, 'content').ok).toBe(false);
      expect(validateMessage({ ...ok, type: t }, 'ui').ok).toBe(false);
    }
  });
});
