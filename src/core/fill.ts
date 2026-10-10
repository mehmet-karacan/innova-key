import { formActionAllowed, type FrameInfo, validateFrameChain } from '../domain/fill-rules';
import type { NormalizeOptions } from '../domain/url';

/**
 * §10.1: doldurma koordinatoru. Icerik betigi bir FIRSAT bildirir (yetki degildir). Core, tarayicidan yeniden cozulen
 * sekme/frame/belge uzerinde butun kapilari calistirir, tek kullanimlik bir operationId uretir; sir yalnizca teslimden hemen
 * once canli belge yeniden dogrulandiktan sonra, o belgeye (gonderenin yanit kanalina) bir kez verilir.
 */

export interface SenderInfo {
  tabId: number;
  frameId: number;
  documentId: string | undefined;
  url: string;
  documentLifecycle?: string | undefined;
}

export type Step = 'both' | 'username' | 'password';
export type Mode = 'auto' | 'manual';

export interface FillRequest {
  step: Step;
  /** Formun action ve secili submit formaction degerleri (CS DOM'dan okur; core yine de dogrular). */
  actions: string[];
}

export type DenyCode =
  | 'LOCKED' | 'POLICY_BLOCKED' | 'NO_PERMISSION' | 'TAB_UNKNOWN' | 'INACTIVE_TAB' | 'UNFOCUSED_WINDOW'
  | 'FRAME_UNKNOWN' | 'NO_DOCUMENT' | 'INACTIVE' | 'OPAQUE' | 'UNSUPPORTED' | 'FOREIGN_ANCESTOR'
  | 'FOREIGN_ACTION' | 'NO_MATCH' | 'NEEDS_TRUST' | 'AMBIGUOUS' | 'DISABLED' | 'ENTRY_VETO' | 'DENIED_ORIGIN'
  | 'BUSY' | 'UNKNOWN_OP' | 'USED' | 'EXPIRED' | 'STALE_DOCUMENT' | 'STALE_EPOCH' | 'STALE_ENTRY' | 'NO_FLOW' | 'NOT_FOUND' | 'INTERNAL';

export type Requested = { ok: true; opId: string } | { ok: false; code: DenyCode };
export type Redeemed = { ok: true; step: Step; username?: string; password?: string; overwrite: boolean } | { ok: false; code: DenyCode };

export interface TabState {
  active: boolean;
  windowId: number;
}

export interface FillPlatform {
  getAllFrames(tabId: number): Promise<FrameInfo[] | null>;
  getTab(tabId: number): Promise<TabState | null>;
  isWindowFocused(windowId: number): Promise<boolean | null>;
  now(): number;
  randomHex(bytes: number): string;
}

export interface SessionView {
  epochId: string;
}

export type SiteDecision =
  | { kind: 'FILL'; entryId: string; scopeRevision: number }
  | { kind: 'DENY'; code: DenyCode };

export interface FillDeps {
  platform: FillPlatform;
  norm?: NormalizeOptions;
  /** Acik oturum yoksa null. fresh gerekmez (sayfa doldurma normal oturumla calisir). */
  session(): Promise<SessionView | null>;
  hasPermission(url: string): Promise<boolean>;
  /** Otomatik mod: eslesme + guven + politika kapilari. Manuel mod: yalniz secilen hesabin uygunlugu. */
  decide(url: string, mode: Mode, preferredEntryId?: string): Promise<SiteDecision>;
  /** Teslim aninda parola ve kullanici adi okunur. */
  credentials(entryId: string, url: string): Promise<{ username: string; password: string; scopeRevision: number } | null>;
}

interface Op {
  id: string;
  key: string;
  tabId: number;
  frameId: number;
  documentId: string;
  origin: string;
  entryId: string;
  scopeRevision: number;
  epochId: string;
  mode: Mode;
  step: Step;
  expires: number;
  state: 'ISSUED' | 'USED';
}

interface Flow {
  entryId: string;
  epochId: string;
  origin: string;
  expires: number;
}

/** Sekme, pencere, belge yasami, ata zinciri ve host izni: istek/teslim/yakalama icin ortak canli kapilar. */
export async function liveChecks(
  d: { platform: FillPlatform; norm?: NormalizeOptions | undefined; hasPermission(url: string): Promise<boolean> },
  s: SenderInfo,
  opts: { requireFocus?: boolean } = {},
): Promise<{ ok: true; origin: string } | { ok: false; code: DenyCode }> {
  const p = d.platform;
  if (!(await d.hasPermission(s.url))) return { ok: false, code: 'NO_PERMISSION' };
  const tab = await p.getTab(s.tabId);
  if (!tab) return { ok: false, code: 'TAB_UNKNOWN' };
  if (!tab.active) return { ok: false, code: 'INACTIVE_TAB' };
  if (opts.requireFocus !== false) {
    const focused = await p.isWindowFocused(tab.windowId);
    // F09/PROD-032: odak bilgisi HATA/BILINMIYOR (null) otomatik sifre teslimi fail-closed;
    // yalniz odakli pencere (true) sifre alabilir
    if (focused !== true) return { ok: false, code: 'UNFOCUSED_WINDOW' };
  }
  if (s.documentLifecycle !== undefined && s.documentLifecycle !== 'active') return { ok: false, code: 'INACTIVE' };
  const frames = await p.getAllFrames(s.tabId);
  if (!frames) return { ok: false, code: 'FRAME_UNKNOWN' };
  const chain = validateFrameChain(frames, s.frameId, s.documentId, d.norm);
  return chain.ok ? { ok: true, origin: chain.origin } : { ok: false, code: chain.code };
}

export const OP_TTL_MS = 30_000;
export const FLOW_TTL_MS = 120_000;

export class FillCoordinator {
  private ops = new Map<string, Op>();
  private busy = new Map<string, string>(); // frame anahtari -> acik opId veya 'PENDING' (istek sürerken)
  private flows = new Map<string, Flow>(); // `${tabId}:${origin}` -> iki adimli login baglami
  private denials = new Map<number, { code: DenyCode; at: number }>(); // sekme basina son ret nedeni (kullaniciya aciklama icin; sir icermez)

  constructor(private readonly d: FillDeps) {}

  private frameKey(tabId: number, frameId: number): string {
    return `${tabId}:${frameId}`;
  }

  private sweep(): void {
    const now = this.d.platform.now();
    for (const [id, op] of this.ops) {
      if (op.expires <= now || op.state === 'USED') {
        // kullanilmis kayit bir sure "USED" olarak kalir (tekrar kullanim bildirimi); eskileri temizle
        if (op.expires + OP_TTL_MS <= now) this.ops.delete(id);
        if (this.busy.get(op.key) === id && op.expires <= now) this.busy.delete(op.key);
      }
    }
    for (const [k, f] of this.flows) if (f.expires <= now) this.flows.delete(k);
  }

  /** Ortak canli kapilar: sekme, pencere, frame zinciri, izin. Hem istek hem teslimde calisir. */
  private liveChecks(s: SenderInfo): Promise<{ ok: true; origin: string } | { ok: false; code: DenyCode }> {
    return liveChecks(this.d, s);
  }

  async request(s: SenderInfo, req: FillRequest, mode: Mode = 'auto', preferredEntryId?: string): Promise<Requested> {
    this.sweep();
    // Frame kilidi ESZAMANLI (ilk await'ten once) alinir: kontrol ile kilit arasinda bosluk kalmaz (A095)
    const key = this.frameKey(s.tabId, s.frameId);
    const held = this.busy.get(key);
    if (held !== undefined) {
      const open = held === 'PENDING' ? null : this.ops.get(held);
      if (held === 'PENDING' || (open && open.state === 'ISSUED' && open.expires > this.d.platform.now())) return { ok: false, code: 'BUSY' };
      this.busy.delete(key);
    }
    this.busy.set(key, 'PENDING');
    // F09/PROD-033: adaptör/decide/crypto exception'inda PENDING slotu SAHIBIYLE temizlenir;
    // baska operasyonun slotu silinmez, kuyruk olmez ve exception INTERNAL ret olarak doner (cokme yok)
    try {
      const res = await this.requestInner(s, req, mode, preferredEntryId, key);
      if (!res.ok && this.busy.get(key) === 'PENDING') this.busy.delete(key);
      if (!res.ok) this.denials.set(s.tabId, { code: res.code, at: this.d.platform.now() });
      else this.denials.delete(s.tabId);
      return res;
    } catch (e) {
      this.denials.set(s.tabId, { code: 'INTERNAL', at: this.d.platform.now() });
      return { ok: false, code: 'INTERNAL' }; // kuyruk canli; finally slotu birakir
    } finally {
      if (this.busy.get(key) === 'PENDING') this.busy.delete(key); // exception yolu: slot birakilir
    }
  }

  private async requestInner(s: SenderInfo, req: FillRequest, mode: Mode, preferredEntryId: string | undefined, key: string): Promise<Requested> {
    const sess = await this.d.session();
    if (!sess) return { ok: false, code: 'LOCKED' };
    const live = await this.liveChecks(s);
    if (!live.ok) return live;
    if (!s.documentId) return { ok: false, code: 'NO_DOCUMENT' };
    for (const a of req.actions) if (!formActionAllowed(a, s.url, this.d.norm)) return { ok: false, code: 'FOREIGN_ACTION' };

    // Iki adimli login: parola adimi, ayni sekme+origin'deki kisa omurlu baglamla ayni hesaba baglanir
    let preferred = preferredEntryId;
    if (req.step === 'password' && mode === 'auto') {
      const flow = this.flows.get(`${s.tabId}:${live.origin}`);
      if (flow && flow.epochId === sess.epochId && flow.expires > this.d.platform.now()) preferred = flow.entryId;
    }
    const dec = await this.d.decide(s.url, mode, preferred);
    if (dec.kind === 'DENY') return { ok: false, code: dec.code };

    const op: Op = {
      id: this.d.platform.randomHex(16), key, tabId: s.tabId, frameId: s.frameId, documentId: s.documentId, origin: live.origin,
      entryId: dec.entryId, scopeRevision: dec.scopeRevision, epochId: sess.epochId, mode, step: req.step,
      expires: this.d.platform.now() + OP_TTL_MS, state: 'ISSUED',
    };
    this.ops.set(op.id, op);
    this.busy.set(key, op.id);
    return { ok: true, opId: op.id };
  }

  async redeem(s: SenderInfo, opId: string, actions: string[] = []): Promise<Redeemed> {
    this.sweep();
    const op = this.ops.get(opId);
    if (!op) return { ok: false, code: 'UNKNOWN_OP' };
    if (op.state === 'USED') return { ok: false, code: 'USED' };
    if (op.expires <= this.d.platform.now()) return this.fail(op, 'EXPIRED');
    // Baska belge/frame/sekme operationId'yi kullanamaz (gezinme yarisi, replay)
    if (s.tabId !== op.tabId || s.frameId !== op.frameId || !s.documentId || s.documentId !== op.documentId) return this.fail(op, 'STALE_DOCUMENT');

    const sess = await this.d.session();
    if (!sess) return this.fail(op, 'LOCKED');
    if (sess.epochId !== op.epochId) return this.fail(op, 'STALE_EPOCH');
    const live = await this.liveChecks(s);
    if (!live.ok) return this.fail(op, live.code);
    if (live.origin !== op.origin) return this.fail(op, 'STALE_DOCUMENT');
    // action/formaction teslim aninda yeniden dogrulanir: son dakika degisimi kontrolu asamaz (A087)
    for (const a of actions) if (!formActionAllowed(a, s.url, this.d.norm)) return this.fail(op, 'FOREIGN_ACTION');

    // Politika/kapsam/guven/revizyon yeniden degerlendirilir (talepten teslime degismis olabilir)
    const dec = await this.d.decide(s.url, op.mode, op.entryId);
    if (dec.kind === 'DENY') return this.fail(op, dec.code);
    if (dec.entryId !== op.entryId || dec.scopeRevision !== op.scopeRevision) return this.fail(op, 'STALE_ENTRY');

    const cred = await this.d.credentials(op.entryId, s.url);
    if (!cred) return this.fail(op, 'NOT_FOUND');
    if (cred.scopeRevision !== op.scopeRevision) return this.fail(op, 'STALE_ENTRY');

    // Son kontrol sonrasi tek kullanim isaretlenir (sir yalniz bir kez yolculuk eder)
    if (op.state !== 'ISSUED') return { ok: false, code: 'USED' };
    op.state = 'USED';
    if (this.busy.get(op.key) === op.id) this.busy.delete(op.key);

    if (op.step === 'username') {
      this.flows.set(`${op.tabId}:${op.origin}`, { entryId: op.entryId, epochId: op.epochId, origin: op.origin, expires: this.d.platform.now() + FLOW_TTL_MS });
      return { ok: true, step: 'username', username: cred.username, overwrite: op.mode === 'manual' };
    }
    if (op.step === 'password') return { ok: true, step: 'password', password: cred.password, overwrite: op.mode === 'manual' };
    return { ok: true, step: 'both', username: cred.username, password: cred.password, overwrite: op.mode === 'manual' };
  }

  /** Guvenlik reddi terminaldir: operasyon silinir, tekrar kuyruga konmaz. */
  private fail(op: Op, code: DenyCode): { ok: false; code: DenyCode } {
    op.state = 'USED';
    if (this.busy.get(op.key) === op.id) this.busy.delete(op.key);
    return { ok: false, code };
  }

  /** Navigasyon, sekme degisimi, kilit, politika/izin degisimi: bekleyen islemler iptal. */
  cancelTab(tabId: number): void {
    this.denials.delete(tabId);
    for (const op of this.ops.values()) if (op.tabId === tabId) this.fail(op, 'STALE_DOCUMENT');
    for (const k of [...this.flows.keys()]) if (k.startsWith(`${tabId}:`)) this.flows.delete(k);
  }
  cancelFrame(tabId: number, frameId: number): void {
    for (const op of this.ops.values()) if (op.tabId === tabId && op.frameId === frameId) this.fail(op, 'STALE_DOCUMENT');
  }
  cancelAll(): void {
    for (const op of this.ops.values()) this.fail(op, 'LOCKED');
    this.flows.clear();
    this.busy.clear();
  }

  /** Kullaniciya "neden doldurulmadi" gostermek icin; 5 dk sonra eskir. */
  lastDenial(tabId: number): DenyCode | null {
    const d = this.denials.get(tabId);
    if (!d || this.d.platform.now() - d.at > 300_000) return null;
    return d.code;
  }

  /** Test/denetim: acik ve kullanilmis operasyon sayilari (sir icermez). */
  stats(): { issued: number; used: number; flows: number } {
    let issued = 0;
    let used = 0;
    for (const op of this.ops.values()) op.state === 'ISSUED' ? issued++ : used++;
    return { issued, used, flows: this.flows.size };
  }
}
