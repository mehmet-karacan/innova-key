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

  it('mesaj sinifi: CS_* yalniz content, UI_* yalniz ui; content hicbir UI_* turunu gonderemez', async () => {
    const { MESSAGE_SPECS } = await import('../../src/shared/protocol');
    for (const [t, spec] of Object.entries(MESSAGE_SPECS)) {
      if (t.startsWith('CS_')) expect(spec.from, t).toBe('content');
      else expect(spec.from, t).toBe('ui');
      const msg = { protocolVersion: PROTOCOL_VERSION, requestId: 'abcdef12-3456', type: t };
      if (t.startsWith('UI_')) expect(validateMessage(msg, 'content'), t).toEqual({ ok: false, code: 'SENDER_NOT_ALLOWED' });
    }
  });

  it('buyuk yukler yalniz kayit kaydetme mesajinda serbest; digerleri 1 KiB alti', async () => {
    const { MESSAGE_SPECS } = await import('../../src/shared/protocol');
    for (const [t, spec] of Object.entries(MESSAGE_SPECS)) {
      if (t === 'UI_ENTRY_SAVE') expect(spec.maxBytes).toBeGreaterThan(100_000);
      else if (t === 'UI_IMPORT_BEGIN') expect(spec.maxBytes, t).toBeLessThanOrEqual(12_000_000); // 8 MiB dosya + Base64 (yalniz UI; icerik betigi gonderemez)
      else if (t === 'CS_CAPTURE') expect(spec.maxBytes, t).toBeLessThanOrEqual(40_000); // parola 8 KiB + kullanici adi 1 KiB (JSON kacislari dahil)
      else if (t === 'CS_FILL_REQUEST' || t === 'CS_FILL_REDEEM') expect(spec.maxBytes, t).toBeLessThanOrEqual(4096); // en cok 4 action x 2048
      else expect(spec.maxBytes, t).toBeLessThanOrEqual(1024);
    }
  });
});
