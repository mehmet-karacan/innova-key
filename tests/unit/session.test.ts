import { describe, expect, it, vi } from 'vitest';
import {
  CLOCK_BACK_TOLERANCE_MS, DEFAULT_LIMITS, FRESH_AUTH_MS, type Limits, MIN_LIMITS, type OsIdleState,
  resolveLimits, SessionManager, type SessionPlatform, type SessionRecord,
} from '../../src/core/session';
import { toHex } from '../../src/vault/bytes';

const T0 = 1_800_000_000_000;
const DEK = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const META = { vaultId: '00000000-0000-4000-8000-000000000001', keyEpoch: 1 };

function fake(over: Partial<SessionPlatform> = {}) {
  const st = {
    now: T0,
    rec: undefined as unknown,
    os: 'active' as OsIdleState,
    alarm: undefined as number | null | undefined,
    counter: 0,
    restrictFails: false,
    setDelay: null as Promise<void> | null,
  };
  const p: SessionPlatform = {
    now: () => st.now,
    getSession: async () => st.rec,
    setSession: async (r: SessionRecord) => {
      if (st.setDelay) await st.setDelay;
      st.rec = structuredClone(r);
    },
    clearSession: async () => {
      st.rec = undefined;
    },
    restrictAccess: async () => {
      if (st.restrictFails) throw new Error('setAccessLevel yok');
    },
    osIdleState: async () => st.os,
    scheduleAlarm: async (at) => {
      st.alarm = at;
    },
    randomHex: (n) => (++st.counter).toString(16).padStart(n * 2, '0'),
    ...over,
  };
  return { st, p };
}

async function unlocked(opts: { limits?: () => Promise<Limits>; policyBlocked?: () => Promise<boolean>; onLock?: (r: string) => void } = {}) {
  const f = fake();
  const sm = new SessionManager(f.p, {
    limits: opts.limits ?? (async () => ({ ...DEFAULT_LIMITS })),
    ...(opts.policyBlocked ? { policyBlocked: opts.policyBlocked } : {}),
    ...(opts.onLock ? { onLock: opts.onLock } : {}),
  });
  await sm.bootstrap();
  const b = sm.beginUnlock('ui-1', 'unlock', META) as { attemptId: string };
  const r = (await sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META })) as { epochId: string };
  return { ...f, sm, epochId: r.epochId };
}

const advance = (st: { now: number }, ms: number) => {
  st.now += ms;
};

describe('limitler (§8)', () => {
  it('varsayilan 300/900; kullanici ve politika yalniz kisaltir; alt sinira kenetlenir; gecersiz degerler yok sayilir', () => {
    expect(resolveLimits()).toEqual({ idleSeconds: 300, absoluteSeconds: 900 });
    expect(resolveLimits({ idleSeconds: 120 }, { absoluteSeconds: 600 })).toEqual({ idleSeconds: 120, absoluteSeconds: 600 });
    expect(resolveLimits({ idleSeconds: 99999, absoluteSeconds: 99999 })).toEqual({ idleSeconds: 300, absoluteSeconds: 900 }); // uzatma yok
    expect(resolveLimits({ idleSeconds: 1, absoluteSeconds: 1 })).toEqual({ idleSeconds: MIN_LIMITS.idleSeconds, absoluteSeconds: MIN_LIMITS.absoluteSeconds });
    expect(resolveLimits({ idleSeconds: Number.NaN, absoluteSeconds: -5 }, { idleSeconds: Infinity })).toEqual({ idleSeconds: 300, absoluteSeconds: 900 });
    expect(resolveLimits({ idleSeconds: 200 }, { idleSeconds: 100 }).idleSeconds).toBe(100); // en kisa kazanir
  });
});

describe('A056 baslatma / session hatasi fail-closed', () => {
  it('bootstrap bitmeden sir isteyen her sey NOT_READY', async () => {
    const { p } = fake();
    const sm = new SessionManager(p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    expect(await sm.guard()).toEqual({ ok: false, code: 'NOT_READY' });
    expect(sm.beginUnlock('u', 'unlock', META)).toEqual({ code: 'NOT_READY' });
  });

  it('TRUSTED_CONTEXTS ayari basarisizsa unlock kapanir', async () => {
    const f = fake();
    f.st.restrictFails = true;
    const sm = new SessionManager(f.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    expect(sm.state).toBe('FAILED');
    expect(sm.beginUnlock('u', 'unlock', META)).toEqual({ code: 'BOOTSTRAP_FAILED' });
    expect(await sm.guard()).toEqual({ ok: false, code: 'BOOTSTRAP_FAILED' });
    expect((await sm.status()).state).toBe('BOOTSTRAP_FAILED');
  });

  it('storage okuma/yazma hatasi yanlis "acik" gostermez', async () => {
    const f = fake({ getSession: async () => { throw new Error('API yok'); } });
    const sm = new SessionManager(f.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    expect((await sm.guard()).ok).toBe(false);

    const g = fake({ setSession: async () => { throw new Error('QuotaExceeded'); } });
    const sm2 = new SessionManager(g.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm2.bootstrap();
    const b = sm2.beginUnlock('u', 'unlock', META) as { attemptId: string };
    expect(await sm2.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META })).toEqual({ code: 'LOCKED' });
    expect(g.st.rec).toBeUndefined();
  });

  it('bozuk/sema disi kayit temizlenir ve kilitli sayilir', async () => {
    const { sm, st } = await unlocked();
    st.rec = { v: 1, dek: 'x' };
    expect(await sm.guard()).toEqual({ ok: false, code: 'LOCKED' });
    expect(st.rec).toBeUndefined();
  });
});

describe('unlock / guard temel', () => {
  it('acik oturum DEK dondurur; durum UNLOCKED; kayit yalniz sessiondadir', async () => {
    const { sm, st, epochId } = await unlocked();
    const g = await sm.guard({ epochId });
    expect(g.ok && toHex(g.session.dek)).toBe(toHex(DEK));
    expect((await sm.status()).state).toBe('UNLOCKED');
    expect(st.alarm).toBe(T0 + 300_000); // idle < absolute
  });
});

describe('A047/A054 sure doldu: alarm olmasa da reddedilir; mutlak sure uzamaz', () => {
  it('alarm hic calismadan sure gecince ilk sir istegi reddedilir ve anahtar silinir', async () => {
    const { sm, st } = await unlocked();
    advance(st, 901_000);
    expect(await sm.guard({ activity: true })).toEqual({ ok: false, code: 'LOCKED' });
    expect(st.rec).toBeUndefined();
  });

  it('kullanici surekli etkin olsa da 900 sn sonra kilit (mutlak sure)', async () => {
    const { sm, st, epochId } = await unlocked();
    for (let i = 0; i < 8; i++) {
      advance(st, 100_000); // 800 sn
      expect((await sm.touch(epochId)).ok).toBe(true);
    }
    advance(st, 100_000); // 900 sn
    expect((await sm.touch(epochId)).ok).toBe(false);
    expect(st.rec).toBeUndefined();
  });

  it('enforce() (alarm) suresi dolmus oturumu temizler; dolmamisa dokunmaz', async () => {
    const { sm, st } = await unlocked();
    advance(st, 10_000);
    await sm.enforce();
    expect(st.rec).toBeDefined();
    advance(st, 900_000);
    await sm.enforce();
    expect(st.rec).toBeUndefined();
  });

  it('politika sonradan mutlak sureyi kisaltirsa canli oturuma uygulanir', async () => {
    let lim: Limits = { ...DEFAULT_LIMITS };
    const { sm, st } = await unlocked({ limits: async () => lim });
    advance(st, 100_000);
    expect((await sm.guard()).ok).toBe(true);
    lim = { idleSeconds: 300, absoluteSeconds: 60 };
    expect((await sm.guard()).ok).toBe(false);
    expect(st.rec).toBeUndefined();
  });
});

describe('A045/A046/A053 idle ve OS kilidi; sayfa/CS sure uzatamaz', () => {
  it('idle suresinde kilit; sonradan etkinlik anahtari geri getirmez', async () => {
    const { sm, st, epochId } = await unlocked();
    advance(st, 301_000);
    expect((await sm.guard()).ok).toBe(false);
    st.os = 'active';
    await sm.onOsIdle('active');
    expect((await sm.touch(epochId)).ok).toBe(false);
    expect(await sm.status()).toEqual({ state: 'LOCKED' });
  });

  it('guard (CS/arka plan polling dahil) bosta suresini yenilemez; yalniz UI touch yeniler', async () => {
    const { sm, st, epochId } = await unlocked();
    for (let i = 0; i < 5; i++) {
      advance(st, 50_000);
      expect((await sm.guard({ epochId })).ok).toBe(true); // etkinlik bayragi yok
    }
    advance(st, 51_000); // toplam 301 sn
    expect((await sm.guard()).ok).toBe(false);

    const u = await unlocked();
    for (let i = 0; i < 5; i++) {
      advance(u.st, 200_000 / 4);
      expect((await u.sm.touch(u.epochId)).ok).toBe(true); // UI etkinligi bosta suresini yeniler
    }
  });

  it('OS "locked" olayi ve guard icindeki OS "locked"/"idle" durumu kilitler (simule)', async () => {
    const a = await unlocked();
    await a.sm.onOsIdle('locked');
    expect(a.st.rec).toBeUndefined();

    const b = await unlocked();
    b.st.os = 'locked';
    expect((await b.sm.guard()).ok).toBe(false);
    expect(b.st.rec).toBeUndefined();

    const c = await unlocked();
    c.st.os = 'idle';
    expect((await c.sm.guard()).ok).toBe(false);
  });

  it('kilit olayi epoch degistirir: eski epoch ile gelen UI yetkisi gecersiz', async () => {
    const a = await unlocked();
    const old = a.epochId;
    await a.sm.lock('MANUAL');
    expect((await a.sm.guard({ epochId: old })).ok).toBe(false);
    const b = a.sm.beginUnlock('ui-2', 'unlock', META) as { attemptId: string };
    const r = (await a.sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META })) as { epochId: string };
    expect(r.epochId).not.toBe(old);
    expect(await a.sm.guard({ epochId: old })).toEqual({ ok: false, code: 'STALE_EPOCH' }); // A052
    expect((await a.sm.guard({ epochId: r.epochId })).ok).toBe(true);
  });
});

describe('A048/A049 uyku-donus ve saat sicramasi', () => {
  it('uyku sonrasi (deadline asildi) ilk sir islemi baslamaz', async () => {
    const { sm, st } = await unlocked();
    advance(st, 2 * 3600_000);
    const g = await sm.guard({ fresh: true });
    expect(g).toEqual({ ok: false, code: 'LOCKED' });
    expect(st.rec).toBeUndefined();
  });

  it('saat belirgin geri giderse fail-closed kilit; kucuk sapma izinli ama sure uzamaz', async () => {
    const small = await unlocked();
    advance(small.st, 100_000);
    expect((await small.sm.guard()).ok).toBe(true);
    small.st.now -= 30_000; // tolerans icinde
    expect((await small.sm.guard()).ok).toBe(true);
    small.st.now = T0 + 901_000; // gercek deadline: saat geri oynasa da deadline mutlak
    expect((await small.sm.guard()).ok).toBe(false);

    const big = await unlocked();
    advance(big.st, 200_000);
    expect((await big.sm.guard()).ok).toBe(true);
    big.st.now -= 200_000 + CLOCK_BACK_TOLERANCE_MS + 1000;
    expect((await big.sm.guard()).ok).toBe(false);
    expect(big.st.rec).toBeUndefined();
  });

  it('saat unlock anindan once ise (geri sicrama) kilitler', async () => {
    const { sm, st } = await unlocked();
    st.now = T0 - 10 * 60_000;
    expect((await sm.guard()).ok).toBe(false);
  });

  it('tutarsiz deadline (kayit kurcalanmis) kilitler', async () => {
    const { sm, st } = await unlocked();
    (st.rec as SessionRecord).deadline += 3600_000;
    expect((await sm.guard()).ok).toBe(false);
    expect(st.rec).toBeUndefined();
  });
});

describe('A050/A051 gec KDF cevabi ve cakisan unlock', () => {
  it('unlock surerken kilit gelirse eski sonuc kasayi acamaz', async () => {
    const f = fake();
    const sm = new SessionManager(f.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    const b = sm.beginUnlock('ui-1', 'unlock', META) as { attemptId: string };
    await sm.lock('MANUAL'); // KDF hala hesaplaniyor
    expect(await sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META })).toEqual({ code: 'STALE_ATTEMPT' });
    expect(f.st.rec).toBeUndefined();
  });

  it('setSession sirasinda kilit gelirse yazilan oturum birakilmaz', async () => {
    const f = fake();
    let release!: () => void;
    f.st.setDelay = new Promise<void>((r) => (release = r));
    const sm = new SessionManager(f.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    const b = sm.beginUnlock('ui-1', 'unlock', META) as { attemptId: string };
    const pending = sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META });
    await new Promise((r) => setTimeout(r, 5));
    const locking = sm.lock('OS_LOCK'); // yazim bitmeden kilit
    release();
    expect(await pending).toEqual({ code: 'STALE_ATTEMPT' });
    await locking;
    expect(f.st.rec).toBeUndefined();
  });

  it('iki UI: yalniz son deneme gecerli; deneme tek kullanimlik', async () => {
    const f = fake();
    const sm = new SessionManager(f.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    const a = sm.beginUnlock('ui-A', 'unlock', META) as { attemptId: string };
    const b = sm.beginUnlock('ui-B', 'unlock', META) as { attemptId: string };
    expect(await sm.completeUnlock(a.attemptId, { dek: DEK.slice(), ...META })).toEqual({ code: 'STALE_ATTEMPT' });
    expect(f.st.rec).toBeUndefined();
    expect('epochId' in (await sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META }))).toBe(true);
    expect(await sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META })).toEqual({ code: 'STALE_ATTEMPT' });
  });

  it('yanlis vaultId/keyEpoch veya kisa DEK ile tamamlanamaz', async () => {
    const f = fake();
    const sm = new SessionManager(f.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm.bootstrap();
    const b = sm.beginUnlock('u', 'unlock', META) as { attemptId: string };
    expect(await sm.completeUnlock(b.attemptId, { dek: DEK.slice(), ...META, keyEpoch: 2 })).toEqual({ code: 'INVALID' });
    expect(f.st.rec).toBeUndefined();
  });

  it('touch/guard yazimi kilitle yarisinda oturumu diriltemez', async () => {
    const { sm, st, epochId } = await unlocked();
    advance(st, 5000);
    await Promise.all([sm.touch(epochId), sm.touch(epochId), sm.lock('MANUAL'), sm.guard({ activity: true })]);
    expect(st.rec).toBeUndefined();
    expect((await sm.status()).state).toBe('LOCKED');
  });
});

describe('A055 taze dogrulama (core guard)', () => {
  it('FRESH_AUTH_MS sonrasi hassas islem reddedilir; reauth ile yenilenir ama sure uzamaz', async () => {
    const { sm, st, epochId } = await unlocked();
    advance(st, FRESH_AUTH_MS - 1000);
    expect((await sm.guard({ epochId, fresh: true })).ok).toBe(true);
    advance(st, 5000); // aktif olsa bile
    await sm.touch(epochId);
    expect(await sm.guard({ epochId, fresh: true })).toEqual({ ok: false, code: 'FRESH_AUTH_REQUIRED' });
    expect((await sm.guard({ epochId })).ok).toBe(true); // hassas olmayan islem sorunsuz

    const r = sm.beginUnlock('ui-1', 'reauth', META) as { attemptId: string };
    expect('epochId' in (await sm.completeUnlock(r.attemptId, { dek: DEK.slice(), ...META }))).toBe(true);
    expect((await sm.guard({ epochId, fresh: true })).ok).toBe(true);
    advance(st, 900_000); // mutlak sure reauth ile uzamadi
    expect((await sm.guard()).ok).toBe(false);
  });

  it('reauth yanlis DEK ile veya kilitliyken kabul edilmez', async () => {
    const { sm } = await unlocked();
    const r = sm.beginUnlock('ui-1', 'reauth', META) as { attemptId: string };
    expect(await sm.completeUnlock(r.attemptId, { dek: new Uint8Array(32).fill(9), ...META })).toEqual({ code: 'INVALID' });

    const f = fake();
    const sm2 = new SessionManager(f.p, { limits: async () => ({ ...DEFAULT_LIMITS }) });
    await sm2.bootstrap();
    const r2 = sm2.beginUnlock('ui-1', 'reauth', META) as { attemptId: string };
    expect(await sm2.completeUnlock(r2.attemptId, { dek: DEK.slice(), ...META })).toEqual({ code: 'LOCKED' });
    expect(f.st.rec).toBeUndefined();
  });
});

describe('politika ve bildirim', () => {
  it('policy kill switch oturumu kapatir', async () => {
    let blocked = false;
    const { sm, st } = await unlocked({ policyBlocked: async () => blocked });
    expect((await sm.guard()).ok).toBe(true);
    blocked = true;
    expect(await sm.guard()).toEqual({ ok: false, code: 'POLICY_BLOCKED' });
    expect(st.rec).toBeUndefined();
  });

  it('onLock her kilitte nedenle cagrilir; bildirim hatasi kilidi bozmaz', async () => {
    const onLock = vi.fn(() => { throw new Error('UI yok'); });
    const { sm, st } = await unlocked({ onLock });
    await sm.lock('MANUAL');
    expect(onLock).toHaveBeenCalledWith('MANUAL');
    expect(st.rec).toBeUndefined();
    expect(st.alarm).toBeNull();
  });
});
