import { type Captured, type CaptureKind, type Plan, type PlanMode } from '../domain/capture-rules';
import type { NormalizeOptions } from '../domain/url';
import { utf8Length } from '../vault/bytes';
import { type CandidateData, type CandidateStore } from './candidates';
import { type DenyCode, type FillPlatform, liveChecks, type SenderInfo } from './fill';

/**
 * §11.1: kaydetme/guncelleme onerisi koordinatoru. Icerik betigi kullanici gonderme eylemini bildirir (yetki degildir);
 * core kilit, izin, politika, sekme/frame zinciri ve eslesmeyi kendisi cozer. Aday hicbir zaman kendiliginden kalici kasaya yazilmaz.
 */

export type CaptureDeny =
  | DenyCode
  | 'INVALID_INPUT' | 'NO_CHANGE' | 'TOO_LARGE' | 'NOT_FOUND' | 'EXISTS' | 'NOT_ELIGIBLE' | 'WRITE_FAILED' | 'CLAIMED';

export interface OpenSessionLite {
  epochId: string;
  dek: Uint8Array;
  vaultId: string;
  keyEpoch: number;
}

export type Analysis = { ok: true; origin: string; plan: Plan } | { ok: false; code: CaptureDeny };

export interface CaptureDeps {
  platform: FillPlatform;
  norm?: NormalizeOptions;
  store: CandidateStore;
  /** Acik oturum (DEK kopyasi) ile calistirir; oturum yoksa null. */
  withSession<T>(fn: (s: OpenSessionLite) => Promise<T>): Promise<T | null>;
  hasPermission(url: string): Promise<boolean>;
  /** Eslesme + politika + oneri karari (kasadaki kayitlar core tarafindan okunur). */
  analyze(url: string, captured: Captured): Promise<Analysis>;
  createEntry(s: OpenSessionLite, a: { origin: string; username: string; password: string; title: string }): Promise<{ id: string }>;
  updatePassword(s: OpenSessionLite, entryId: string, password: string): Promise<void>;
  /** Rozet/bildirim guncellemesi (sekme basina). */
  onChange?(tabId: number): void;
  now(): number;
}

export interface CaptureRequest {
  kind: CaptureKind;
  username: string;
  password: string;
}

export interface CandidateView {
  id: string;
  tabId: number;
  kind: CaptureKind;
  mode: PlanMode;
  /** Dogrulanmis kaynak origin: kayit kapsami bundan turetilir; sonraki sayfa adresi degil (A104). */
  origin: string;
  username: string;
  targets: Plan['targets'];
  preselect?: string;
  reason: Plan['reason'];
  expiresInSec: number;
}

export type Confirm =
  | { action: 'CREATE'; title?: string }
  | { action: 'UPDATE'; targetEntryId: string };

const MAX_USER = 1024;
const MAX_PASS = 8192;

export class CaptureCoordinator {
  constructor(private readonly d: CaptureDeps) {}

  async capture(s: SenderInfo, req: CaptureRequest): Promise<{ ok: true } | { ok: false; code: CaptureDeny }> {
    if (typeof req.username !== 'string' || typeof req.password !== 'string' || (req.kind !== 'LOGIN' && req.kind !== 'NEW')) return { ok: false, code: 'INVALID_INPUT' };
    if (req.password.length === 0 || utf8Length(req.password) > MAX_PASS || utf8Length(req.username) > MAX_USER) return { ok: false, code: 'INVALID_INPUT' };
    const documentId = s.documentId;
    if (!documentId) return { ok: false, code: 'NO_DOCUMENT' };

    // Kasa kilitliyken form parolasi toplanmaz ve sonradan acilacak kuyrukta saklanmaz (A102)
    const out = await this.d.withSession(async (sess) => {
      const live = await liveChecks(this.d, s, { requireFocus: false }); // izin + sekme + zincir (host izni yoksa gizlice izlenmez, A100)
      if (!live.ok) return { ok: false as const, code: live.code as CaptureDeny };
      const an = await this.d.analyze(s.url, { kind: req.kind, username: req.username, password: req.password });
      if (!an.ok) return an;
      if (an.plan.mode === 'NONE') return { ok: false as const, code: 'NO_CHANGE' as const };
      // F06/PROD-022: yakalanan gercek path korunur (EXACT_PATH kapsami confirm'te aynen kullanilir)
      let path = '';
      try {
        const u = new URL(s.url);
        path = u.origin === an.origin ? `${u.pathname}${u.search}` : '/';
      } catch {
        path = '/';
      }
      const data: CandidateData = {
        kind: req.kind, origin: an.origin, path, username: req.username, password: req.password, plan: an.plan, capturedAt: this.d.now(),
      };
      const r = await this.d.store.add(sess.dek, { tabId: s.tabId, frameId: s.frameId, documentId }, data);
      if (!r.ok) return { ok: false as const, code: r.code };
      return { ok: true as const };
    });
    if (out === null) return { ok: false, code: 'LOCKED' };
    if (out.ok) this.d.onChange?.(s.tabId);
    return out;
  }

  /** Parola icermeyen gorunum. Kilitliyse bos liste (aday da zaten silinmistir). */
  async list(tabId: number): Promise<CandidateView[] | null> {
    return this.d.withSession(async (sess) => {
      const out: CandidateView[] = [];
      for (const m of (await this.d.store.list()).filter((x) => x.tabId === tabId)) {
        const o = await this.d.store.open(sess.dek, m.id);
        if (!o) continue;
        const { data } = o;
        out.push({
          id: m.id, tabId: m.tabId, kind: data.kind, mode: data.plan.mode, origin: data.origin, username: data.username,
          targets: data.plan.targets, ...(data.plan.preselect ? { preselect: data.plan.preselect } : {}), reason: data.plan.reason,
          expiresInSec: Math.max(0, Math.ceil((m.expires - this.d.now()) / 1000)),
        });
      }
      return out;
    });
  }

  /**
   * Kullanici onayi. Onay aninda kapilar YENIDEN calisir (A107): host izni, politika, kapsam; eski adayla kisit asilamaz.
   * Hedef, guncel onerideki uygun kayitlardan biri olmali.
   *
   * F06/PROD-021/022: aday confirm'e girmeden TEKIL sahiplenilir (claim): ayni aday icin ikinci eszamanli confirm
   * `CLAIMED` reddedilir; tek kalici etki garanti edilir. Analiz URL'si yakalanan gercek origin+path'tir
   * (root fallback yok, PROD-022). Basarili onay adayi kalici siler: ayni confirm retry'si `NOT_FOUND`
   * (ikinci kayit uretmez, PROD-021 yanit kaybi idempotency).
   */
  async confirm(id: string, c: Confirm): Promise<{ ok: true; entryId: string } | { ok: false; code: CaptureDeny }> {
    if (this.claimed.has(id)) return { ok: false, code: 'CLAIMED' }; // tekil sahiplik: eszamanli ikinci confirm
    this.claimed.add(id);
    try {
      return await this.confirmInner(id, c);
    } finally {
      this.claimed.delete(id); // basarili/basarisiz sonrasinda claim birakilir (aday kalici silinir)
    }
  }

  private claimed = new Set<string>();

  private async confirmInner(id: string, c: Confirm): Promise<{ ok: true; entryId: string } | { ok: false; code: CaptureDeny }> {
    const res = await this.d.withSession(async (sess): Promise<{ ok: true; entryId: string; tabId: number } | { ok: false; code: CaptureDeny; drop?: { tabId: number } }> => {
      const o = await this.d.store.open(sess.dek, id);
      if (!o) return { ok: false, code: 'NOT_FOUND' };
      const { data, meta } = o;
      // F06/PROD-022: yakalanan gercek origin+path (root fallback degil)
      const url = `${data.origin}${data.path || '/'}`;
      const drop = { tabId: meta.tabId };
      if (!(await this.d.hasPermission(url))) return { ok: false, code: 'NO_PERMISSION', drop };
      const fresh = await this.d.analyze(url, { kind: data.kind, username: data.username, password: data.password });
      if (!fresh.ok) return { ok: false, code: fresh.code, drop };
      if (fresh.origin !== data.origin) return { ok: false, code: 'NOT_ELIGIBLE', drop }; // kaynak baglantisi korunur (A104)

      if (c.action === 'CREATE') {
        // Ayni kullanici adli kayit varsa yeni kayit yerine acik guncelleme gerekir
        if (data.username !== '' && fresh.plan.targets.some((t) => t.username === data.username)) return { ok: false, code: 'EXISTS' };
        const title = (c.title ?? '').trim() || new URL(data.origin).hostname;
        try {
          const e = await this.d.createEntry(sess, { origin: data.origin, username: data.username, password: data.password, title });
          return { ok: true, entryId: e.id, tabId: meta.tabId };
        } catch {
          return { ok: false, code: 'WRITE_FAILED' };
        }
      }
      if (!fresh.plan.targets.some((t) => t.entryId === c.targetEntryId)) return { ok: false, code: 'NOT_ELIGIBLE' };
      try {
        await this.d.updatePassword(sess, c.targetEntryId, data.password);
        return { ok: true, entryId: c.targetEntryId, tabId: meta.tabId };
      } catch {
        return { ok: false, code: 'WRITE_FAILED' };
      }
    });
    if (res === null) return { ok: false, code: 'LOCKED' };
    if (res.ok) {
      await this.d.store.remove(id);
      this.d.onChange?.(res.tabId);
      return { ok: true, entryId: res.entryId };
    }
    if (res.drop) {
      await this.d.store.remove(id); // izin/politika kalktiysa aday artik gecersiz
      this.d.onChange?.(res.drop.tabId);
    }
    return { ok: false, code: res.code };
  }

  async dismiss(id: string): Promise<void> {
    const metas = await this.d.store.list();
    const m = metas.find((x) => x.id === id);
    await this.d.store.remove(id);
    if (m) this.d.onChange?.(m.tabId);
  }

  /** Kilit, politika veya izin degisimi: tum adaylar silinir. */
  async clearAll(): Promise<void> {
    const tabs = new Set((await this.d.store.list()).map((m) => m.tabId));
    await this.d.store.clear();
    for (const t of tabs) this.d.onChange?.(t);
  }

  async clearTab(tabId: number): Promise<void> {
    await this.d.store.removeForTab(tabId);
    this.d.onChange?.(tabId);
  }
}
