import { b64decStrict, b64enc, equalBytes } from '../vault/bytes';

/** §8: varsayilanlar. Kullanici ve kurum yalniz kisaltabilir. */
export const DEFAULT_LIMITS = { idleSeconds: 300, absoluteSeconds: 900 } as const;
export const MIN_LIMITS = { idleSeconds: 15, absoluteSeconds: 30 } as const;
/** Reveal/copy/export/rekey icin son ana parola dogrulamasindan gecebilecek azami sure. */
export const FRESH_AUTH_MS = 120_000;
/** Wall clock bundan fazla geri giderse fail-closed kilit. */
export const CLOCK_BACK_TOLERANCE_MS = 60_000;

export interface Limits {
  idleSeconds: number;
  absoluteSeconds: number;
}

/** Kullanici ve politika degerlerinin en kisasi; alt sinirlara kenetlenir; "hic kilitleme" yok. */
export function resolveLimits(user?: Partial<Limits>, policy?: Partial<Limits>): Limits {
  const pick = (k: keyof Limits): number => {
    const vals = [DEFAULT_LIMITS[k], user?.[k], policy?.[k]].filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
    );
    return Math.max(MIN_LIMITS[k], Math.min(...vals));
  };
  return { idleSeconds: pick('idleSeconds'), absoluteSeconds: pick('absoluteSeconds') };
}

export type LockReason = 'MANUAL' | 'IDLE' | 'EXPIRED' | 'OS_LOCK' | 'CLOCK' | 'INCONSISTENT' | 'POLICY' | 'REKEY' | 'STARTUP';
export type OsIdleState = 'active' | 'idle' | 'locked';
export type GuardCode =
  | 'NOT_READY' | 'BOOTSTRAP_FAILED' | 'LOCKED' | 'STALE_EPOCH' | 'FRESH_AUTH_REQUIRED' | 'POLICY_BLOCKED';
export type AttemptCode = 'NOT_READY' | 'BOOTSTRAP_FAILED' | 'STALE_ATTEMPT' | 'LOCKED' | 'INVALID';

export interface SessionPlatform {
  now(): number;
  getSession(): Promise<unknown>;
  setSession(record: SessionRecord): Promise<void>;
  clearSession(): Promise<void>;
  /** storage.local/session/managed -> TRUSTED_CONTEXTS; basarisizsa firlatir. */
  restrictAccess(): Promise<void>;
  osIdleState(idleSeconds: number): Promise<OsIdleState>;
  /** Alarm yalniz temizligi tetikler; null => alarmi kaldir. */
  scheduleAlarm(atMs: number | null): Promise<void>;
  randomHex(bytes: number): string;
}

/** storage.session'da (yalniz guvenilir baglamlar) saklanan kayit. dek: raw 32 bayt, Base64. */
export interface SessionRecord {
  v: 1;
  epochId: string;
  vaultId: string;
  keyEpoch: number;
  dek: string;
  unlockedAt: number;
  absoluteMs: number;
  deadline: number;
  idleMs: number;
  lastActivity: number;
  lastAuth: number;
  lastSeen: number;
}

export interface OpenSession {
  dek: Uint8Array;
  vaultId: string;
  keyEpoch: number;
  epochId: string;
}

export type GuardResult = { ok: true; session: OpenSession } | { ok: false; code: GuardCode };

export interface UnlockMeta {
  vaultId: string;
  keyEpoch: number;
}

interface Attempt {
  id: string;
  uiId: string;
  mode: 'unlock' | 'reauth';
  gen: number;
  meta: UnlockMeta;
}

export interface SessionOptions {
  limits: () => Promise<Limits>;
  policyBlocked?: () => Promise<boolean>;
  onLock?: (reason: LockReason) => void | Promise<void>;
}

const KEYS = ['v', 'epochId', 'vaultId', 'keyEpoch', 'dek', 'unlockedAt', 'absoluteMs', 'deadline', 'idleMs', 'lastActivity', 'lastAuth', 'lastSeen'];

function parseRecord(raw: unknown): SessionRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).length !== KEYS.length || !KEYS.every((k) => Object.hasOwn(r, k))) return null;
  const num = (k: string) => typeof r[k] === 'number' && Number.isFinite(r[k] as number);
  if (r['v'] !== 1 || typeof r['epochId'] !== 'string' || typeof r['vaultId'] !== 'string' || typeof r['dek'] !== 'string') return null;
  if (!['keyEpoch', 'unlockedAt', 'absoluteMs', 'deadline', 'idleMs', 'lastActivity', 'lastAuth', 'lastSeen'].every(num)) return null;
  try {
    if (b64decStrict(r['dek'] as string).length !== 32) return null;
  } catch {
    return null;
  }
  return r as unknown as SessionRecord;
}

/**
 * Oturum yasam dongusu. Yetki kaynagi storage.session'daki kayittir; bellekte yalniz deneme (attempt)
 * bilgisi tutulur. Worker yeniden baslarsa bekleyen denemeler kaybolur (fail-closed); gecerli kayit
 * yeniden okunur ve her sir isleminde guard'dan gecer. Alarm yalniz temizlik icindir.
 */
export class SessionManager {
  private ready: 'NOT_READY' | 'READY' | 'FAILED' = 'NOT_READY';
  private gen = 0;
  private attempt: Attempt | null = null;
  private tail: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly p: SessionPlatform,
    private readonly o: SessionOptions,
  ) {}

  /** Tum mutasyonlar tek sirada: touch/guard yazimi kilit sonrasi oturumu diriltemez. */
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.tail.then(fn, fn);
    this.tail = run.catch(() => undefined);
    return run;
  }

  get state(): 'NOT_READY' | 'READY' | 'FAILED' {
    return this.ready;
  }

  async bootstrap(): Promise<void> {
    try {
      await this.p.restrictAccess();
      this.ready = 'READY';
    } catch {
      this.ready = 'FAILED';
      await this.p.clearSession().catch(() => undefined);
    }
  }

  private notReady(): 'NOT_READY' | 'BOOTSTRAP_FAILED' | null {
    return this.ready === 'READY' ? null : this.ready === 'FAILED' ? 'BOOTSTRAP_FAILED' : 'NOT_READY';
  }

  private async readRecord(): Promise<SessionRecord | null> {
    const raw = await this.p.getSession();
    if (raw === undefined || raw === null) return null;
    const rec = parseRecord(raw);
    if (!rec) await this.p.clearSession(); // bozuk kayit: fail-closed
    return rec;
  }

  private async lockInner(reason: LockReason): Promise<void> {
    this.gen++; // bekleyen unlock/reauth sonuclari gecersiz
    this.attempt = null;
    await this.p.clearSession();
    await this.p.scheduleAlarm(null).catch(() => undefined);
    try {
      await this.o.onLock?.(reason);
    } catch {
      /* UI bildirimi basarisiz olsa da kilit gecerli */
    }
  }

  lock(reason: LockReason): Promise<void> {
    // Seri siranin disinda da hemen gecersiz kil (bekleyen attempt'ler anlik kesilsin)
    this.gen++;
    this.attempt = null;
    return this.serial(() => this.lockInner(reason));
  }

  /** chrome.idle.onStateChanged. */
  onOsIdle(state: OsIdleState): Promise<void> {
    if (state === 'locked') return this.lock('OS_LOCK');
    if (state === 'idle') return this.lock('IDLE');
    return Promise.resolve(); // 'active' anahtari geri getirmez
  }

  /** Alarm: zaman asimini degerlendirir; gec calissa da guard zaten sureyi denetler. */
  enforce(): Promise<void> {
    return this.serial(async () => {
      const rec = await this.readRecord();
      if (!rec) return;
      const reason = await this.expiryReason(rec, this.p.now());
      if (reason) await this.lockInner(reason);
    });
  }

  private async expiryReason(rec: SessionRecord, now: number): Promise<LockReason | null> {
    const lim = await this.o.limits();
    if (now < rec.lastSeen - CLOCK_BACK_TOLERANCE_MS || now < rec.unlockedAt - CLOCK_BACK_TOLERANCE_MS) return 'CLOCK';
    if (rec.deadline !== rec.unlockedAt + rec.absoluteMs || rec.absoluteMs <= 0 || rec.idleMs <= 0) return 'INCONSISTENT';
    const deadline = rec.unlockedAt + Math.min(rec.absoluteMs, lim.absoluteSeconds * 1000); // politika kisaltabilir
    if (now >= deadline) return 'EXPIRED';
    const idleMs = Math.min(rec.idleMs, lim.idleSeconds * 1000);
    if (now - rec.lastActivity >= idleMs) return 'IDLE';
    return null;
  }

  /** Giris: yeni unlock/reauth denemesi. Son deneme kazanir; oncekiler gecersiz. */
  beginUnlock(uiId: string, mode: 'unlock' | 'reauth', meta: UnlockMeta): { attemptId: string } | { code: AttemptCode } {
    const nr = this.notReady();
    if (nr) return { code: nr };
    const a: Attempt = { id: this.p.randomHex(16), uiId, mode, gen: this.gen, meta };
    this.attempt = a;
    return { attemptId: a.id };
  }

  attemptMeta(attemptId: string): (UnlockMeta & { mode: 'unlock' | 'reauth' }) | null {
    const a = this.attempt;
    return a && a.id === attemptId && a.gen === this.gen ? { ...a.meta, mode: a.mode } : null;
  }

  /** Dogrulanmis DEK ile oturumu ac (veya reauth ile tazele). Tek kullanimlik; gec/eski sonuc reddedilir. */
  completeUnlock(attemptId: string, secret: { dek: Uint8Array } & UnlockMeta): Promise<{ epochId: string } | { code: AttemptCode }> {
    return this.completeInner(attemptId, secret).catch(async () => {
      await this.p.clearSession().catch(() => undefined); // yazim hatasi: yari acik oturum birakilmaz
      return { code: 'LOCKED' as const };
    });
  }

  private completeInner(attemptId: string, secret: { dek: Uint8Array } & UnlockMeta): Promise<{ epochId: string } | { code: AttemptCode }> {
    return this.serial(async () => {
      const nr = this.notReady();
      if (nr) return { code: nr };
      const a = this.attempt;
      if (!a || a.id !== attemptId || a.gen !== this.gen) return { code: 'STALE_ATTEMPT' as const };
      this.attempt = null; // tek kullanim
      if (a.meta.vaultId !== secret.vaultId || a.meta.keyEpoch !== secret.keyEpoch || secret.dek.length !== 32) return { code: 'INVALID' as const };
      const now = this.p.now();
      const lim = await this.o.limits();
      const gen = this.gen;

      if (a.mode === 'reauth') {
        const rec = await this.readRecord();
        if (!rec) return { code: 'LOCKED' as const };
        if (rec.vaultId !== secret.vaultId || rec.keyEpoch !== secret.keyEpoch || !equalBytes(b64decStrict(rec.dek), secret.dek)) return { code: 'INVALID' as const };
        if ((await this.expiryReason(rec, now)) !== null) {
          await this.lockInner('EXPIRED');
          return { code: 'LOCKED' as const };
        }
        await this.p.setSession({ ...rec, lastAuth: now, lastActivity: now, lastSeen: Math.max(rec.lastSeen, now) });
        return { epochId: rec.epochId };
      }

      const absoluteMs = lim.absoluteSeconds * 1000;
      const rec: SessionRecord = {
        v: 1, epochId: this.p.randomHex(16), vaultId: secret.vaultId, keyEpoch: secret.keyEpoch, dek: b64enc(secret.dek),
        unlockedAt: now, absoluteMs, deadline: now + absoluteMs, idleMs: lim.idleSeconds * 1000,
        lastActivity: now, lastAuth: now, lastSeen: now,
      };
      await this.p.setSession(rec);
      if (gen !== this.gen) {
        // Yazim sirasinda kilit/iptal geldi: oturum birakilmaz
        await this.p.clearSession();
        return { code: 'STALE_ATTEMPT' as const };
      }
      await this.reschedule(rec);
      return { epochId: rec.epochId };
    });
  }

  private reschedule(rec: SessionRecord): Promise<void> {
    return this.p.scheduleAlarm(Math.min(rec.deadline, rec.lastActivity + rec.idleMs)).catch(() => undefined);
  }

  /** Yalniz guvenilir UI eylemi cagirmalidir; deadline uzamaz, yalniz bosta-suresi yenilenir. */
  touch(epochId: string): Promise<GuardResult> {
    return this.guard({ epochId, activity: true });
  }

  /** Her sir islemi bu kapidan gecer. Alarm calismasa bile sure burada denetlenir. */
  guard(req: { epochId?: string; fresh?: boolean; activity?: boolean } = {}): Promise<GuardResult> {
    // Depolama/API hatasi fail-closed: yanlis "acik" gorunmez (A056).
    return this.guardInner(req).catch(() => ({ ok: false as const, code: 'LOCKED' as const }));
  }

  private guardInner(req: { epochId?: string; fresh?: boolean; activity?: boolean }): Promise<GuardResult> {
    return this.serial(async () => {
      const nr = this.notReady();
      if (nr) return { ok: false as const, code: nr };
      // Operation lease: bekletilen (asenkron) her kontrol sirasinda kilit/epoch nesli degisirse
      // sir teslim etmeden don. Kilit, ilk await ONCESI senkron gen++ yaptigindan burada yakalanir.
      const gen0 = this.gen;
      const rec = await this.readRecord();
      if (!rec) return { ok: false as const, code: 'LOCKED' as const };
      if (gen0 !== this.gen) return { ok: false as const, code: 'LOCKED' as const };
      const now = this.p.now();

      const reason = await this.expiryReason(rec, now);
      if (reason) {
        await this.lockInner(reason);
        return { ok: false as const, code: 'LOCKED' as const };
      }
      if (gen0 !== this.gen) return { ok: false as const, code: 'LOCKED' as const };
      const lim = await this.o.limits();
      if (gen0 !== this.gen) return { ok: false as const, code: 'LOCKED' as const };
      const os = await this.p.osIdleState(Math.max(MIN_LIMITS.idleSeconds, Math.min(rec.idleMs / 1000, lim.idleSeconds)));
      if (gen0 !== this.gen) return { ok: false as const, code: 'LOCKED' as const }; // OS/politika beklesinde kilit
      if (os !== 'active') {
        await this.lockInner(os === 'locked' ? 'OS_LOCK' : 'IDLE');
        return { ok: false as const, code: 'LOCKED' as const };
      }
      if (await this.o.policyBlocked?.()) {
        if (gen0 !== this.gen) return { ok: false as const, code: 'LOCKED' as const };
        await this.lockInner('POLICY');
        return { ok: false as const, code: 'POLICY_BLOCKED' as const };
      }
      if (gen0 !== this.gen) return { ok: false as const, code: 'LOCKED' as const };
      if (req.epochId !== undefined && req.epochId !== rec.epochId) return { ok: false as const, code: 'STALE_EPOCH' as const };
      if (req.fresh && now - rec.lastAuth > FRESH_AUTH_MS) return { ok: false as const, code: 'FRESH_AUTH_REQUIRED' as const };

      const next: SessionRecord = {
        ...rec,
        lastSeen: Math.max(rec.lastSeen, now),
        lastActivity: req.activity ? now : rec.lastActivity,
      };
      if (next.lastSeen - rec.lastSeen > 1000 || next.lastActivity !== rec.lastActivity) {
        await this.p.setSession(next);
        if (req.activity) await this.reschedule(next);
      }
      // Sir donusunden HEMEN ONCE son lease kontrolu: yazim asiminda kilit geldiyse DEK kopyasi donmez
      if (gen0 !== this.gen) return { ok: false as const, code: 'LOCKED' as const };
      return { ok: true as const, session: { dek: b64decStrict(rec.dek), vaultId: rec.vaultId, keyEpoch: rec.keyEpoch, epochId: rec.epochId } };
    });
  }

  async status(): Promise<{ state: 'NOT_READY' | 'BOOTSTRAP_FAILED' | 'LOCKED' | 'UNLOCKED'; epochId?: string }> {
    const nr = this.notReady();
    if (nr) return { state: nr };
    const g = await this.guard();
    return g.ok ? { state: 'UNLOCKED', epochId: g.session.epochId } : { state: 'LOCKED' };
  }
}

/** Kullanimdan sonra DEK kopyasini sifirla (fiziksel silme garantisi degildir). */
export function release(s: OpenSession): void {
  s.dek.fill(0);
}
