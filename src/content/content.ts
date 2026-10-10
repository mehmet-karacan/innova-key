import { newRequestId, PROTOCOL_VERSION } from '../shared/protocol';
import { applyFill, watchUserEdits, type Secrets } from './fill-dom';
import { readCapture } from './capture-dom';
import { findLoginCandidate, type Candidate } from './scan';

/**
 * Icerik betigi (isolated world). Bir FIRSAT bildirir; yetki degildir. Sayfaya kasa anahtari, hesap listesi veya capability yazilmaz.
 * Akis: CS_FILL_REQUEST -> (core tum kapilari calistirir) opId -> CS_FILL_REDEEM -> sir yalniz bu belgeye, bir kez.
 */

type Reply = { ok: boolean; code?: string; opId?: string; step?: Secrets['step']; username?: string; password?: string; overwrite?: boolean };
const send = (type: string, payload?: Record<string, unknown>): Promise<Reply> =>
  chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type, ...(payload ? { payload } : {}) });

const handled = new WeakSet<HTMLInputElement>(); // basarili doldurma / guvenlik reddi terminaldir
let attempts = 0;
let busy = false;
let queuedManual: string | undefined; // meşgulken gelen acik kullanici eylemi kaybolmaz
const MAX_ATTEMPTS = 6; // sinirli yeniden deneme: sonsuz tarama/CPU dongusu yok
const MUTATION_DEBOUNCE_MS = 300;
const INITIAL_RETRIES = 3;
const INITIAL_RETRY_MS = 700;

function key(c: Candidate): HTMLInputElement | null {
  return c.password ?? c.username;
}

async function run(manualOpId?: string): Promise<void> {
  if (busy) {
    if (manualOpId) queuedManual = manualOpId;
    return;
  }
  busy = true;
  try {
    const c = findLoginCandidate(document);
    if (!c) return;
    const k = key(c);
    if (!k || (handled.has(k) && !manualOpId)) return;
    if (!manualOpId && attempts++ >= MAX_ATTEMPTS) return;

    let opId = manualOpId;
    if (!opId) {
      const req = await send('CS_FILL_REQUEST', { step: c.step, actions: c.actions });
      if (!req.ok || !req.opId) {
        // Guvenlik reddi ve kalici ret terminaldir (tekrar kuyruga konmaz); gecici durumlar sonraki turda yeniden denenebilir
        if (req.code && !['LOCKED', 'BUSY', 'INACTIVE_TAB', 'UNFOCUSED_WINDOW'].includes(req.code)) handled.add(k);
        return;
      }
      opId = req.opId;
    }
    const red = await send('CS_FILL_REDEEM', { opId, actions: c.actions });
    if (!red.ok) {
      handled.add(k);
      return;
    }
    // Teslimden sonra son kontrol ve doldurma (core tek belgeye gonderdi; CS yine de alani ve adresi yeniden dogrular)
    const again = findLoginCandidate(document) ?? c;
    const secrets: Secrets = { step: red.step ?? 'both', username: red.username, password: red.password, overwrite: red.overwrite === true };
    const res = applyFill(again.password === c.password || again.username === c.username ? again : c, secrets, location.origin);
    // F10/PROD-034: manual push step 'both' dayatmasi username-only formlarda NOTHING birakir; handled isaretlenmez,
    // gecici terminal olmayan sonuc: sonraki turda gercek adimla (username) yeniden istenir
    if (res.code === 'NOTHING' && !manualOpId) {
      void send('CS_FILL_RESULT', { opId, filled: 0, code: res.code });
      return; // attempts tuketildi; sonraki schedule taramasi gercek adimi bulur
    }
    handled.add(k);
    void send('CS_FILL_RESULT', { opId, filled: res.filled, code: res.code });
    secrets.username = undefined;
    secrets.password = undefined;
  } catch {
    /* uzanti yeniden yuklenmis olabilir; sessizce birak */
  } finally {
    busy = false;
    if (queuedManual) {
      const q = queuedManual;
      queuedManual = undefined;
      void run(q);
    }
  }
}

// ---- Kaydetme adayi (§11.1): yalniz kullanicinin gonderme eylemi aninda; tus kaydi / surekli izleme yok ----
// F07/PROD-024: capture submitter/form baglamina bagli; alakasiz buton form parolasi toplamaz.
let lastSent: { u: string; p: string; at: number } | null = null;
async function captureNow(ctx?: { form?: HTMLFormElement | null; submitter?: Element | null }): Promise<void> {
  try {
    // Kilit/izin/politika sinyali core'da dogrulanir; CS sifreyi send basarili olmadan temizler (finally)
    const c = readCapture(document, ctx);
    if (!c) return;
    // Ayni gonderme icin cift sinyal (click + submit) tek adaya iner; bounded TTL
    if (lastSent && lastSent.u === c.username && lastSent.p === c.password && Date.now() - lastSent.at < 5000) return;
    lastSent = { u: c.username, p: c.password, at: Date.now() };
    try {
      await send('CS_CAPTURE', { kind: c.kind, username: c.username, password: c.password });
    } finally {
      lastSent.p = ''; // bellekte gereksiz tutma: send sonucundan bagimsiz temizlenir (F07/PROD-026)
    }
  } catch {
    /* uzanti yeniden yuklenmis olabilir */
  } finally {
    if (lastSent && !lastSent.p) lastSent = lastSent.p === '' && Date.now() - lastSent.at >= 5000 ? null : lastSent;
  }
}
const userGesture = () => (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive !== false;
const SUBMITTISH = /^(submit|image)$/i;

function watchCapture(): void {
  // isTrusted ve kullanici etkinlestirmesi yalniz YARDIMCI sinyaldir; karar core ve kullanicidadir
  document.addEventListener('submit', (e) => {
    if (!e.isTrusted || !userGesture()) return;
    const form = e.target instanceof HTMLFormElement ? e.target : null;
    const sub = (e as SubmitEvent).submitter instanceof Element ? (e as SubmitEvent).submitter : null;
    void captureNow({ form, submitter: sub });
  }, true);
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !(e.target instanceof Element)) return;
    const b = e.target.closest('button, input[type="submit"], input[type="image"], [role="button"]');
    if (!b) return;
    const type = b.getAttribute('type');
    const submitish = (b instanceof HTMLButtonElement && (!type || SUBMITTISH.test(type))) || (b instanceof HTMLInputElement && SUBMITTISH.test(b.type)) || b.getAttribute('role') === 'button';
    if (!submitish) return;
    // F07/PROD-024: gercek submitter/form baglami tasinir; alakasiz buton form parolasi toplamaz
    const form = (b instanceof HTMLButtonElement || b instanceof HTMLInputElement ? b.form : null) ?? b.closest('form');
    void captureNow({ form, submitter: b });
  }, true);
  document.addEventListener('keydown', (e) => {
    if (!e.isTrusted || e.key !== 'Enter' || !(e.target instanceof HTMLInputElement) || e.target.type !== 'password') return;
    // Enter ile gonderim: parola alaninin formu baglamda tasınır (default submit)
    void captureNow({ form: e.target.form ?? e.target.closest('form'), submitter: e.target });
  }, true);
}

let timer: number | undefined;
let mo: MutationObserver | null = null; // F11/PROD-038: tekil observer; BFCache dönüşünde çoğalmaz
function schedule(delay = MUTATION_DEBOUNCE_MS): void {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void run(), delay);
}

// F11/PROD-039: tarama bütçesi — tur başına sınırlı node; yoğun mutation'da tam belge döngüsü sürmez
const SCAN_BUDGET_NODES = 1500;
const SCAN_BUDGET_MS = 40;

function start(): void {
  watchUserEdits(document);
  watchCapture();
  // Sinirli ilk tarama yeniden denemesi (form henuz olusmamis olabilir)
  for (let i = 0; i < INITIAL_RETRIES; i++) window.setTimeout(() => void run(), 100 + i * INITIAL_RETRY_MS);
  // SPA: yalniz eklenen/degisen alt aglar icin debounced MutationObserver (tekil observer)
  if (!mo) {
    mo = new MutationObserver((muts) => {
      if (muts.some((m) => m.addedNodes.length > 0 || m.type === 'attributes')) schedule();
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type', 'hidden', 'style', 'class', 'disabled'] });
  }
  // BFCache / geri-ileri: bekleyen firsatlar bayat sayilir ve canli belgeyle yeniden degerlendirilir (A093)
  window.addEventListener('pageshow', (e) => {
    if ((e as PageTransitionEvent).persisted) {
      attempts = 0;
      schedule(50);
    }
  });
  // Sekme arka plandayken reddedilen firsat, kullanici donunce canli belgeyle yeniden degerlendirilir
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') schedule(150);
  });
  window.addEventListener('pagehide', () => {
    mo?.disconnect();
    mo = null; // F11: BFCache dönüşünde tekil yeniden bağlanır
  });
}

// Core'dan manuel doldurma tetigi: yalniz kendi uzanti kimligi ve core worker'indan (parola tasimaz, yalniz opId)
chrome.runtime.onMessage.addListener((raw, sender) => {
  const m = raw as { type?: string; payload?: { opId?: string } } | null;
  if (sender.id !== chrome.runtime.id || sender.url !== chrome.runtime.getURL('core.js')) return;
  if (m?.type === 'CORE_FILL_PUSH' && typeof m.payload?.opId === 'string') void run(m.payload.opId);
  // Sekme etkinlesti (core bildirir; sir tasimaz): gecici retleri (arka sekme/odaksiz pencere) canli belgeyle yeniden degerlendir
  if (m?.type === 'CORE_REEVALUATE') {
    attempts = 0;
    schedule(100);
  }
});

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
