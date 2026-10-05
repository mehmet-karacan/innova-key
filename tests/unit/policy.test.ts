import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POLICY, isStricter, parsePolicy, policyLimits, RESTRICTIVE_POLICY, secretOpsBlocked, unreadablePolicy,
} from '../../src/domain/policy';
import { DEFAULT_LIMITS, resolveLimits, SessionManager, type SessionPlatform, type SessionRecord } from '../../src/core/session';

const ok = (raw: unknown) => parsePolicy(raw);

describe('A135 managed sema', () => {
  it('politika yok: yerel varsayilanlar (NONE), bloklu degil', () => {
    for (const raw of [undefined, null, {}]) {
      const s = ok(raw);
      expect(s.status).toBe('NONE');
      expect(s.policy).toEqual(DEFAULT_POLICY);
      expect(secretOpsBlocked(s)).toBe(false);
    }
  });

  it('gecerli politika alanlari uygulanir', () => {
    const s = ok({
      allowAutoFill: false, approvedAutoFillOrigins: ['https://app.example.com', 'https://app.example.com:8443'],
      blockedOrigins: ['https://kotu.example.com'], allowExternalSites: false, maxUnlockedSeconds: 600, idleLockSeconds: 120,
      allowEncryptedExport: false, allowClipboardCopy: true,
    });
    expect(s.status).toBe('OK');
    expect(s.policy.approvedAutoFillOrigins).toHaveLength(2);
    expect(s.policy.maxUnlockedSeconds).toBe(600);
    expect(s.policy.allowClipboardCopy).toBe(true);
  });

  it.each([
    ['joker', { approvedAutoFillOrigins: ['https://*.example.com'] }],
    ['joker 2', { approvedAutoFillOrigins: ['*'] }],
    ['path', { approvedAutoFillOrigins: ['https://app.example.com/giris'] }],
    ['sondaki egik cizgi', { approvedAutoFillOrigins: ['https://app.example.com/'] }],
    ['http', { approvedAutoFillOrigins: ['http://app.example.com'] }],
    ['userinfo', { approvedAutoFillOrigins: ['https://u:p@app.example.com'] }],
    ['IP', { approvedAutoFillOrigins: ['https://10.0.0.1'] }],
    ['sahte kok', { blockedOrigins: ['innova.com.tr'] }],
    ['dizi degil', { blockedOrigins: 'https://a.example.com' }],
    ['dizide sayi', { blockedOrigins: [1] }],
    ['trailing dot', { approvedAutoFillOrigins: ['https://app.example.com.'] }],
    ['bool yerine metin', { disabled: 'true' }],
    ['bool yerine sayi', { allowAutoFill: 1 }],
    ['ttl metin', { maxUnlockedSeconds: '600' }],
    ['ttl negatif', { maxUnlockedSeconds: -5 }],
    ['ttl sifir', { idleLockSeconds: 0 }],
    ['ttl kesirli', { maxUnlockedSeconds: 60.5 }],
    ['ttl NaN', { idleLockSeconds: Number.NaN }],
    ['ttl alt sinir alti (30)', { maxUnlockedSeconds: 10 }],
    ['idle alt sinir alti (15)', { idleLockSeconds: 5 }],
    ['bilinmeyen anahtar', { disabled: false, bilinmeyen: 1 }],
    ['kok dizi', []],
  ])('%s -> INVALID, fail-closed', (_n, raw) => {
    const s = ok(raw);
    expect(s.status).toBe('INVALID');
    expect(s.blocked).toBe(true);
    expect(s.errors.length).toBeGreaterThan(0);
    expect(secretOpsBlocked(s)).toBe(true);
    expect(s.policy).toEqual(RESTRICTIVE_POLICY); // permissive varsayilana cekilmez
  });

  it('hata kodlari deger icermez (sizinti yok)', () => {
    const s = ok({ approvedAutoFillOrigins: ['https://gizli-kurum.example.com/yol'], maxUnlockedSeconds: 1 });
    expect(JSON.stringify(s.errors)).not.toMatch(/gizli|example/);
  });

  it('ust sinirin ustu yalniz kirpilir', () => {
    const s = ok({ maxUnlockedSeconds: 99999, idleLockSeconds: 99999 });
    expect(s.status).toBe('OK');
    expect(s.policy.maxUnlockedSeconds).toBe(900);
    expect(s.policy.idleLockSeconds).toBe(300);
  });
});

describe('A136 kisitlayici birlesim', () => {
  it('minimum TTL; kullanici ust siniri artiramaz; politika varsayilanin ustune cikarmaz', () => {
    const p = ok({ maxUnlockedSeconds: 600, idleLockSeconds: 120 });
    expect(resolveLimits({ idleSeconds: 200, absoluteSeconds: 800 }, policyLimits(p))).toEqual({ idleSeconds: 120, absoluteSeconds: 600 });
    expect(resolveLimits({ idleSeconds: 60, absoluteSeconds: 100 }, policyLimits(p))).toEqual({ idleSeconds: 60, absoluteSeconds: 100 });
    expect(resolveLimits({ idleSeconds: 99999, absoluteSeconds: 99999 }, policyLimits(ok(undefined)))).toEqual({ ...DEFAULT_LIMITS });
  });
});

describe('A137 bozuk / okunamayan policy', () => {
  it('okuma hatasi "politika yok" sanilmaz', () => {
    const s = unreadablePolicy();
    expect(s.status).toBe('UNREADABLE');
    expect(secretOpsBlocked(s)).toBe(true);
    expect(s.policy.allowAutoFill).toBe(false);
    expect(s.policy.allowEncryptedExport).toBe(false);
  });
});

describe('A138 canli degisim', () => {
  const base = ok({ maxUnlockedSeconds: 600, approvedAutoFillOrigins: ['https://a.example.com'] });
  it.each([
    ['kill switch', { disabled: true }],
    ['otomatik doldurma kapandi', { allowAutoFill: false }],
    ['dis siteler kapandi', { allowExternalSites: false }],
    ['export kapandi', { allowEncryptedExport: false }],
    ['sure kisaldi', { maxUnlockedSeconds: 300 }],
    ['idle kisaldi', { idleLockSeconds: 60 }],
    ['origin engellendi', { maxUnlockedSeconds: 600, blockedOrigins: ['https://b.example.com'], approvedAutoFillOrigins: ['https://a.example.com'] }],
    ['onay kaldirildi', { maxUnlockedSeconds: 600 }],
  ])('%s daha sikidir', (_n, raw) => expect(isStricter(base, ok(raw))).toBe(true));

  it('gevsetme veya ayni politika daha siki degildir; gecerliden bozuguna gecis sikidir', () => {
    expect(isStricter(base, base)).toBe(false);
    expect(isStricter(base, ok({ maxUnlockedSeconds: 900, approvedAutoFillOrigins: ['https://a.example.com', 'https://c.example.com'] }))).toBe(false);
    expect(isStricter(base, ok({ maxUnlockedSeconds: 'x' }))).toBe(true);
    expect(isStricter(base, unreadablePolicy())).toBe(true);
  });
});

// ---- A138/A139: SessionManager ile entegrasyon (oturum kapanir, kasa silinmez) ----
const T0 = 1_800_000_000_000;
function platform() {
  const st = { now: T0, rec: undefined as unknown, n: 0 };
  const p: SessionPlatform = {
    now: () => st.now,
    getSession: async () => st.rec,
    setSession: async (r: SessionRecord) => { st.rec = structuredClone(r); },
    clearSession: async () => { st.rec = undefined; },
    restrictAccess: async () => undefined,
    osIdleState: async () => 'active',
    scheduleAlarm: async () => undefined,
    randomHex: (n) => (++st.n).toString(16).padStart(n * 2, '0'),
  };
  return { st, p };
}

describe('A139 kill switch ve canli policy ile oturum', () => {
  it('politika sonradan disable olursa yeni sir islemleri kesilir, oturum kapanir', async () => {
    let state = ok(undefined);
    const { st, p } = platform();
    const sm = new SessionManager(p, { limits: async () => ({ ...DEFAULT_LIMITS }), policyBlocked: async () => secretOpsBlocked(state) });
    await sm.bootstrap();
    const meta = { vaultId: '00000000-0000-4000-8000-000000000001', keyEpoch: 1 };
    const b = sm.beginUnlock('u', 'unlock', meta) as { attemptId: string };
    const r = (await sm.completeUnlock(b.attemptId, { dek: new Uint8Array(32).fill(3), ...meta })) as { epochId: string };
    expect((await sm.guard({ epochId: r.epochId })).ok).toBe(true);

    state = ok({ disabled: true });
    expect(await sm.guard({ epochId: r.epochId })).toEqual({ ok: false, code: 'POLICY_BLOCKED' });
    expect(st.rec).toBeUndefined(); // oturum silindi
    state = ok(undefined); // politika kalkinca kasa yeniden acilabilir: veri silinmedi, yalniz ana parola gerekir
    expect((await sm.guard({ epochId: r.epochId })).ok).toBe(false);
    expect(sm.beginUnlock('u', 'unlock', meta)).toHaveProperty('attemptId');
  });

  it('bozuk politika da sir islemlerini keser (A137)', async () => {
    const state = ok({ maxUnlockedSeconds: 1 });
    const { p } = platform();
    const sm = new SessionManager(p, { limits: async () => ({ ...DEFAULT_LIMITS }), policyBlocked: async () => secretOpsBlocked(state) });
    await sm.bootstrap();
    const meta = { vaultId: '00000000-0000-4000-8000-000000000001', keyEpoch: 1 };
    const b = sm.beginUnlock('u', 'unlock', meta) as { attemptId: string };
    await sm.completeUnlock(b.attemptId, { dek: new Uint8Array(32).fill(3), ...meta });
    expect((await sm.guard()).ok).toBe(false);
  });
});
