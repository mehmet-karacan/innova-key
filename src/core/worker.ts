import { policyLimits, secretOpsBlocked } from '../domain/policy';
import { DEFAULT_LIMITS, MIN_LIMITS, resolveLimits } from './session';
import { addCapturedEntry, setEntryPassword, deleteEntry, EntryValidationError, getEntry, listEntries, parseEntryInput, revealPassword, saveEntry, setAutoFillPreference } from './entries';
import { loadUserLimits, saveUserLimits } from './platform-chrome';
import { displayHost, isCorporateHost, normalizeUrl } from '../domain/url';
import { newRequestId, PROTOCOL_VERSION, type SenderClass, validateMessage } from '../shared/protocol';
import { VaultError } from '../vault/errors';
import { VaultRepository } from '../vault/repository';
import { VaultService } from '../vault/service';
import { DeviceTrustStore } from '../vault/trust';
import { hasHostPermission, permissionPatternFor, reconcileContentScripts } from './permissions-chrome';
import { ALARM_NAME, chromePlatform, loadLimits } from './platform-chrome';
import { readPolicy, watchPolicy } from './policy-chrome';
import { release, SessionManager } from './session';
import { pruneUnpermitted, resolveSite, setDefaultAccount, trustOrigin } from './site';
import { UnlockService } from './unlock';
import { FillCoordinator, type SenderInfo, type SiteDecision } from './fill';
import { chromeFillPlatform } from './fill-chrome';
import { CaptureCoordinator, type Analysis } from './capture';
import { CandidateStore, CANDIDATE_TTL_MS } from './candidates';
import { planCapture } from '../domain/capture-rules';
import { TransferService } from './transfer';

// Her kilit olayinda artar: uzun suren isler (sifreleme) commit oncesi kilit olup olmadigini bununla anlar
let lockGen = 0;
// Baslatma bitmeden sir istekleri kabul edilmez (A056): her isleyici `ready`yi bekler, bootstrap basarisizsa fail-closed.
const sessions = new SessionManager(chromePlatform, {
  limits: loadLimits,
  // Kill switch veya bozuk/okunamayan politika: yeni sir islemleri kesilir, oturum kilitlenir (veri silinmez)
  policyBlocked: async () => secretOpsBlocked(await readPolicy()),
  onLock: async (reason) => {
    lockGen++;
    fillCoordinator.cancelAll(); // kilit: bekleyen tum doldurma islemleri gecersiz (A052)
    void captureCoordinator.clearAll(); // kilit: tum kaydetme adaylari silinir (A106)
    transferRef?.clear(); // kilit: bekleyen export/import/rekey/sifirlama akislari gecersiz (A122)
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
// Core hicbir zaman KDF calistirmaz (Argon2id UI worker'inda); bu yuzden WASM paketi core'a girmez.
const noKdf = { derive: async (): Promise<Uint8Array> => { throw new VaultError('KDF_FAILED'); } };
// Tek koordinator (F05): worker omru boyunca AYNI VaultService/DeviceTrustStore instanslari.
// Boylece tum CRUD/trust mutation'lari AYNI serialization kuyrugundan gecer;
// deps() her cagrida yeni instance uretmesi, farkli kuyruklarda ayni repo'ya sessiz ezme yaratiyordu.
let depsCache: { svc: VaultService; trust: DeviceTrustStore } | null = null;
const deps = async () => {
  depsCache ??= { svc: new VaultService(await getRepo(), noKdf), trust: new DeviceTrustStore(await getRepo()) };
  return depsCache;
};

async function withOpenSession<T>(fn: (s: import('./session').OpenSession, lease: () => Promise<boolean>) => Promise<T>, fresh = false): Promise<T | null> {
  const g = await sessions.guard({ fresh });
  if (!g.ok) return null;
  const lease = leaseGuard(lockGen);
  try {
    return await fn(g.session, lease);
  } finally {
    release(g.session);
  }
}

/** Lease guard (F01/F02/F05): bu anin kilit nesli + gecerli acik oturum.
 *  Mutasyonlar ve sir teslimi (reveal/copy) commit/sir karari noktasinda bunu cagirir;
 *  kilit/rekey/import/epoch degisiminde eski istek yazamaz/sir donemez. */
const leaseGuard = (g0: number): (() => Promise<boolean>) => async () => (lockGen === g0 && (await sessions.guard()).ok);

// ---- Tasima / yedek / rekey / kurtarma / sifirlama (W08) ----
let transferRef: TransferService | null = null;
let transferPromise: Promise<TransferService> | null = null;
const getTransfer = (): Promise<TransferService> =>
  (transferPromise ??= getRepo().then((repo) => {
    transferRef = new TransferService({ repo, now: () => Date.now(), exportAllowed: async () => (await readPolicy()).policy.allowEncryptedExport });
    return transferRef;
  }));

const deny = (code: import('./fill').DenyCode): SiteDecision => ({ kind: 'DENY', code });

/** Sayfa doldurma: kararlar core'da (eslesme + guven + politika). Icerik betigi yalniz firsat bildirir. */
const fillCoordinator: FillCoordinator = new FillCoordinator({
  platform: chromeFillPlatform,
  session: async () => withOpenSession(async (s) => ({ epochId: s.epochId })),
  hasPermission: hasHostPermission,
  decide: async (url, mode, preferred) =>
    (await withOpenSession(async (session, lease): Promise<SiteDecision> => {
      const d = await deps();
      const view = await resolveSite({ ...d, policy: await readPolicy(), session, lease }, url);
      const r = view.result;
      if (r.kind === 'UNSUPPORTED') return deny('UNSUPPORTED');
      if (r.kind === 'POLICY_BLOCKED') return deny('POLICY_BLOCKED');
      if (r.kind === 'DENIED_ORIGIN') return deny('DENIED_ORIGIN');
      if (r.kind === 'NO_MATCH') return deny('NO_MATCH');
      if (mode === 'manual') {
        const c = r.manualCandidates.find((x) => x.entryId === preferred);
        return c ? { kind: 'FILL', entryId: c.entryId, scopeRevision: c.scopeRevision } : deny('NO_MATCH');
      }
      const a = r.auto;
      if (a.decision === 'FILL') {
        const c = r.candidates.find((x) => x.entryId === a.entryId);
        return c ? { kind: 'FILL', entryId: c.entryId, scopeRevision: c.scopeRevision } : deny('NO_MATCH');
      }
      if (a.decision === 'NONE') return deny('NO_MATCH');
      return deny(a.decision);
    })) ?? deny('LOCKED'),
  credentials: async (entryId, url) =>
    withOpenSession(async (session, lease) => {
      const d = await deps();
      const view = await resolveSite({ ...d, policy: await readPolicy(), session, lease }, url);
      if (view.result.kind !== 'MATCH') return null;
      const cand = view.result.manualCandidates.find((c) => c.entryId === entryId);
      if (!cand) return null;
      const e = (await d.svc.read(session, lease)).payload.entries.find((x) => x.id === entryId);
      if (!e) return null;
      if (!(await lease())) return null; // sir karari noktasinda son kontrol: kilittir/epoch degistiyse sir gitmez
      return { username: cand.username, password: e.password, scopeRevision: e.scopeRevision };
    }),
});

// ---- Kaydetme adaylari (W07): storage.session'da DEK ile sifreli, 120 sn, 5 aday / 128 KiB ----
const CAND_KEY = 'innova.candidates.v1';
const CAND_ALARM = 'innova.candidates.sweep';
const candidateStore = new CandidateStore({
  read: async () => (await chrome.storage.session.get(CAND_KEY))[CAND_KEY],
  write: (list) => chrome.storage.session.set({ [CAND_KEY]: list }),
  clear: () => chrome.storage.session.remove(CAND_KEY),
});

/** Aday varsa sekmenin rozeti (yalniz sayi; parola/hesap icermez). Gezinme rozeti sifirlayabildiginden olay sonrasi yeniden uygulanir. */
async function refreshBadge(tabId: number): Promise<void> {
  try {
    const n = (await candidateStore.list()).filter((m) => m.tabId === tabId).length;
    await chrome.action.setBadgeText({ tabId, text: n > 0 ? String(n) : '' });
    if (n > 0) await chrome.action.setBadgeBackgroundColor({ tabId, color: '#182C55' });
  } catch {
    /* sekme kapanmis olabilir */
  }
}

const captureCoordinator: CaptureCoordinator = new CaptureCoordinator({
  platform: chromeFillPlatform,
  store: candidateStore,
  now: () => Date.now(),
  withSession: (fn) => withOpenSession(fn),
  hasPermission: hasHostPermission,
  analyze: async (url, captured): Promise<Analysis> =>
    (await withOpenSession(async (session, lease): Promise<Analysis> => {
      const d = await deps();
      const view = await resolveSite({ ...d, policy: await readPolicy(), session, lease }, url);
      const r = view.result;
      if (r.kind === 'UNSUPPORTED') return { ok: false, code: 'UNSUPPORTED' };
      if (r.kind === 'POLICY_BLOCKED') return { ok: false, code: 'POLICY_BLOCKED' };
      if (r.kind === 'DENIED_ORIGIN') return { ok: false, code: 'DENIED_ORIGIN' };
      const n = normalizeUrl(url);
      if (!n.ok) return { ok: false, code: 'UNSUPPORTED' };
      const { payload } = await d.svc.read(session, lease);
      return { ok: true, origin: n.url.origin, plan: planCapture(payload.entries, r.kind === 'MATCH' ? r.manualCandidates : [], captured) };
    })) ?? { ok: false, code: 'LOCKED' },
  // F05: capture mutasyonlari ayni lease kontratinda; kilit/epoch degisirse commit yapmaz
  createEntry: async (s, a) => addCapturedEntry((await deps()).svc, s, a, { opId: crypto.randomUUID(), guard: leaseGuard(lockGen) }),
  updatePassword: async (s, entryId, password) => setEntryPassword((await deps()).svc, s, entryId, password, { opId: crypto.randomUUID(), guard: leaseGuard(lockGen) }),
  onChange: (tabId) => {
    void refreshBadge(tabId);
    void chrome.alarms.create(CAND_ALARM, { when: Date.now() + CANDIDATE_TTL_MS + 1000 }); // TTL sonrasi rozet/depo temizligi
  },
});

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
  if (a.name === CAND_ALARM) {
    // suresi dolan adaylar list() ile depodan silinir; rozetler yeniden hesaplanir
    void candidateStore.list().then(() => chrome.tabs.query({})).then((tabs) => Promise.all(tabs.map((t) => (t.id !== undefined ? refreshBadge(t.id) : undefined))));
  }
});
// Tarayici acilisi, guncelleme ve reload: oturum zaten silinir; ayrica acikca temizle ve izin/script kayitlarini uzlastir.
chrome.runtime.onStartup.addListener(() => void ready.then(() => sessions.lock('STARTUP')).then(() => captureCoordinator.clearAll()).then(reconcileContentScripts));
chrome.runtime.onInstalled.addListener(() => void ready.then(() => sessions.lock('STARTUP')).then(() => captureCoordinator.clearAll()).then(reconcileContentScripts));
// A073: izin degisince dinamik kayitlar uzlastirilir; acikken izni kalkan origin'lerin guveni silinir (A074)
const onPermissionChange = () =>
  void Promise.resolve(fillCoordinator.cancelAll()).then(() => captureCoordinator.clearAll()).then(reconcileContentScripts)
    .then(() => ready)
    .then(async () => {
      const g = await sessions.guard();
      if (!g.ok) return;
      const lease = leaseGuard(lockGen);
      try {
        const d = await deps();
        await pruneUnpermitted({ trust: d.trust, session: g.session, lease }, (origin) => hasHostPermission(`${origin}/`));
      } finally {
        release(g.session);
      }
    })
    .catch(() => undefined);
// Her worker acilisinda idempotent uzlastirma: kayitlar kalici oldugundan ayni sonuc, duplicate yok
void reconcileContentScripts().catch(() => undefined);
chrome.permissions.onAdded.addListener(onPermissionChange);
// Navigasyon, sekme/pencere degisimi, izin degisimi: bekleyen doldurma operasyonlari iptal (A080/A093)
chrome.webNavigation.onBeforeNavigate.addListener((d) => (d.frameId === 0 ? fillCoordinator.cancelTab(d.tabId) : fillCoordinator.cancelFrame(d.tabId, d.frameId)));
chrome.webNavigation.onCommitted.addListener((d) => (d.frameId === 0 ? fillCoordinator.cancelTab(d.tabId) : fillCoordinator.cancelFrame(d.tabId, d.frameId)));
chrome.tabs.onActivated.addListener(({ tabId }) => {
  fillCoordinator.cancelAll();
  // Etkinlesen sekmedeki icerik betiklerine yeniden degerlendirme bildirimi (sir/hesap tasimaz)
  void chrome.tabs.sendMessage(tabId, { protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type: 'CORE_REEVALUATE' }).catch(() => undefined);
});
chrome.tabs.onRemoved.addListener((tabId) => {
  fillCoordinator.cancelTab(tabId);
  void captureCoordinator.clearTab(tabId);
});
chrome.webNavigation.onCommitted.addListener((d) => {
  if (d.frameId === 0) void refreshBadge(d.tabId);
});
chrome.webNavigation.onCompleted.addListener((d) => {
  if (d.frameId === 0) void refreshBadge(d.tabId);
});
chrome.windows.onFocusChanged.addListener(() => fillCoordinator.cancelAll());
chrome.permissions.onRemoved.addListener(onPermissionChange);
// A138: daha siki politika oturumu aninda kapatir (yeniden baslatmaya birakilmaz)
watchPolicy(() => void ready.then(() => sessions.lock('POLICY')));

const str = (v: unknown, max = 256): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

/** URL'yi core kendisi tarayicidan okur; payload'daki URL yetki kaynagi degildir. */
async function tabUrl(tabId: unknown): Promise<string | null> {
  if (typeof tabId !== 'number' || !Number.isInteger(tabId) || tabId < 0) return null;
  try {
    return (await chrome.tabs.get(tabId)).url ?? null;
  } catch {
    return null;
  }
}

async function siteInfo(url: string) {
  const n = normalizeUrl(url);
  const policy = await readPolicy();
  const pol = { status: policy.status, blocked: secretOpsBlocked(policy), errors: policy.errors };
  if (!n.ok) return { ok: true, supported: false, reason: n.reason, policy: pol };
  const d = displayHost(n.url.host);
  return {
    ok: true, supported: true, origin: n.url.origin, host: d, corporate: isCorporateHost(n.url.host, n.url.port),
    pattern: permissionPatternFor(url), browserPermission: await hasHostPermission(url), policy: pol,
  };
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
  const { msg } = v;
  const uiId = sender.documentId ?? sender.url ?? 'ui';
  const payload = (msg.payload ?? {}) as Record<string, unknown>;

  const respond = (p: Promise<unknown>) => {
    p.then(
      (r) => sendResponse({ requestId: msg.requestId, ...(r as object) }),
      (e: unknown) => sendResponse({ requestId: msg.requestId, ok: false, code: e instanceof VaultError ? e.code : 'INTERNAL' }),
    );
    return true;
  };

  // Icerik betigi: her mesaj GUNCEL host izniyle yeniden denetlenir (izni kalkmis eski betik reddedilir, A073)
  if (cls === 'content') {
    return respond(
      (async () => {
        if (!(await hasHostPermission(sender.url ?? ''))) return { ok: false, code: 'PERMISSION_DENIED' };
        if (msg.type === 'CS_HELLO') return { ok: true, documentId: sender.documentId };
        await ready;
        // Gonderen bilgisi tarayicidan gelir (sender); payload'daki beyan yetki degildir
        const info: SenderInfo = { tabId: sender.tab?.id ?? -1, frameId: sender.frameId ?? -1, documentId: sender.documentId, url: sender.url ?? '', documentLifecycle: sender.documentLifecycle };
        const acts = Array.isArray(payload['actions']) ? (payload['actions'] as string[]) : [];
        switch (msg.type) {
          case 'CS_FILL_REQUEST':
            return fillCoordinator.request(info, { step: payload['step'] as 'both' | 'username' | 'password', actions: acts });
          case 'CS_FILL_REDEEM':
            return fillCoordinator.redeem(info, String(payload['opId']), acts);
          case 'CS_CAPTURE':
            return captureCoordinator.capture(info, { kind: payload['kind'] as 'LOGIN' | 'NEW', username: String(payload['username']), password: String(payload['password']) });
          case 'CS_FILL_RESULT':
            return { ok: true };
          default:
            return { ok: false, code: 'INVALID_MESSAGE' };
        }
      })(),
    );
  }

  /** Acik oturum + (isteniyorsa) taze dogrulama; UI etkinligi sayilir.
   *  fn'e lease guard iletilir: mutasyon/sir karar noktasinda kilit/epoch yeniden denetlenir. */
  const withSession = async <T>(fresh: boolean, fn: (s: import('./session').OpenSession, lease: () => Promise<boolean>) => Promise<T>) => {
    await ready;
    const g0 = lockGen;
    const g = await sessions.guard({ activity: true, fresh });
    if (!g.ok) return { ok: false, code: g.code };
    const lease = leaseGuard(g0);
    try {
      return await fn(g.session, lease);
    } finally {
      release(g.session);
    }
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

    // ---- W04: site izinleri ve guven ----
    case 'UI_SITE_INFO':
      // Sir icermez; kilitliyken de calisir (izin paneli)
      return respond(tabUrl(payload['tabId']).then(async (url): Promise<object> => (url ? { ...(await siteInfo(url)), lastFill: fillCoordinator.lastDenial(payload['tabId'] as number) } : { ok: false, code: 'NO_TAB_ACCESS' })));
    case 'UI_SITE_STATUS':
      return respond(
        tabUrl(payload['tabId']).then(async (url) => {
          if (!url) return { ok: false, code: 'NO_TAB_ACCESS' };
          return withSession(false, async (session, lease) => {
            const d = await deps();
            const view = await resolveSite({ ...d, policy: await readPolicy(), session, lease }, url);
            const r = view.result;
            const granted = await hasHostPermission(url);
            // Parola/not hic donmez; yalniz secim icin gereken alanlar
            const slim = r.kind === 'MATCH'
              ? { kind: r.kind, origin: r.origin, tier: r.tier, auto: r.auto, candidates: r.manualCandidates.map((c) => ({ entryId: c.entryId, title: c.title, tier: c.tier, username: c.username, entryAutoFill: c.entryAutoFill })) }
              : r;
            return { ok: true, result: slim, deviceStatus: view.deviceStatus, autoFillDisabled: view.autoFillDisabled, browserPermission: granted };
          });
        }),
      );
    case 'UI_TRUST_ORIGIN':
    case 'UI_SET_DEFAULT': {
      const entryId = str(payload['entryId'], 64);
      if (!entryId) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(
        tabUrl(payload['tabId']).then(async (url) => {
          if (!url) return { ok: false, code: 'NO_TAB_ACCESS' };
          if (!(await hasHostPermission(url))) return { ok: false, code: 'NO_PERMISSION' }; // once tarayici izni
          return withSession(false, async (session, lease) => {
            const d = { ...(await deps()), policy: await readPolicy(), session, lease };
            const r = msg.type === 'UI_TRUST_ORIGIN' ? await trustOrigin(d, url, entryId, payload['makeDefault'] === true) : await setDefaultAccount(d, url, entryId);
            return r === 'OK' ? { ok: true } : { ok: false, code: r };
          });
        }),
      );
    }
    case 'UI_FILL_SELECTED': {
      const entryId = str(payload['entryId'], 64);
      const tabId = payload['tabId'];
      if (!entryId || typeof tabId !== 'number' || !Number.isInteger(tabId) || tabId < 0) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond((async () => {
        await ready;
        // Gercek hedef sekmeyi one getir ve canli belgeyi yeniden dogrula (arka sekmeye sir verilmez)
        const tab = await chrome.tabs.get(tabId).catch(() => null);
        if (!tab) return { ok: false, code: 'TAB_UNKNOWN' };
        await chrome.tabs.update(tabId, { active: true }).catch(() => undefined);
        await chrome.windows.update(tab.windowId, { focused: true }).catch(() => undefined);
        const frames = await chromeFillPlatform.getAllFrames(tabId);
        const top = frames?.find((f) => f.frameId === 0);
        if (!top?.documentId) return { ok: false, code: 'FRAME_UNKNOWN' };
        const info: SenderInfo = { tabId, frameId: 0, documentId: top.documentId, url: top.url, documentLifecycle: top.documentLifecycle };
        const r = await fillCoordinator.request(info, { step: 'both', actions: [] }, 'manual', entryId);
        if (!r.ok) return r;
        // Icerik betigine yalniz opId gider (parola gitmez), yalniz bu belgeye
        try {
          await chrome.tabs.sendMessage(tabId, { protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type: 'CORE_FILL_PUSH', payload: { opId: r.opId } }, { documentId: top.documentId });
        } catch {
          fillCoordinator.cancelTab(tabId);
          return { ok: false, code: 'NO_CONTENT_SCRIPT' };
        }
        return { ok: true };
      })());
    }
    case 'UI_CANDIDATE_LIST': {
      const tabId = payload['tabId'];
      if (typeof tabId !== 'number' || !Number.isInteger(tabId) || tabId < 0) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(
        ready.then(async () => {
          const l = await captureCoordinator.list(tabId);
          return l === null ? { ok: false, code: 'LOCKED' } : { ok: true, candidates: l };
        }),
      );
    }
    case 'UI_CANDIDATE_CONFIRM': {
      const id = str(payload['id'], 64);
      const action = payload['action'];
      const target = str(payload['targetEntryId'], 64);
      const title = typeof payload['title'] === 'string' ? (payload['title'] as string).slice(0, 256) : undefined;
      if (!id || (action !== 'CREATE' && action !== 'UPDATE') || (action === 'UPDATE' && !target)) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(
        ready.then(() =>
          captureCoordinator.confirm(id, action === 'CREATE' ? { action: 'CREATE', ...(title !== undefined ? { title } : {}) } : { action: 'UPDATE', targetEntryId: target! }),
        ),
      );
    }
    case 'UI_CANDIDATE_DISMISS': {
      const id = str(payload['id'], 64);
      if (!id) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(
        ready.then(async () => {
          await captureCoordinator.dismiss(id);
          return { ok: true };
        }),
      );
    }
    case 'UI_EXPORT_BEGIN':
      return respond(withSession(true, async (s) => (await getTransfer()).exportBegin(s)));
    case 'UI_EXPORT_COMPLETE': {
      const id = str(payload['exportId'], 64);
      const kek = str(payload['kek']);
      if (!id || !kek) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(withSession(true, async (s, lease) => {
        const d = await deps();
        return (await getTransfer()).exportComplete(s, id, kek, async () => (await d.svc.read(s, lease)).payload, lease);
      }));
    }
    case 'UI_IMPORT_BEGIN': {
      const file = typeof payload['file'] === 'string' ? (payload['file'] as string) : '';
      const intent = payload['intent'];
      if (!file || (intent !== 'verify' && intent !== 'replace')) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond((async () => {
        await ready;
        if (secretOpsBlocked(await readPolicy())) return { ok: false, code: 'POLICY_BLOCKED' };
        const t = await getTransfer();
        // Saglam bir kasanin yerine gecilecekse acik oturum + taze dogrulama; bos/bozuk durumda oturum olamaz
        if (intent === 'replace' && (await (await getRepo()).inspect()).state === 'OK') {
          return withSession(true, (s) => t.importBegin(file, intent, s));
        }
        return t.importBegin(file, intent, null);
      })());
    }
    case 'UI_IMPORT_COMPLETE': {
      const importId = str(payload['importId'], 64);
      const kekFile = str(payload['kekFile']);
      const kekNew = payload['kekNew'] === undefined ? undefined : str(payload['kekNew']);
      const confirm = payload['confirmReplace'];
      if (!importId || !kekFile || (payload['kekNew'] !== undefined && !kekNew) || (confirm !== undefined && typeof confirm !== 'boolean')) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond((async () => {
        await ready;
        if (secretOpsBlocked(await readPolicy())) return { ok: false, code: 'POLICY_BLOCKED' };
        const t = await getTransfer();
        const run = (s: import('./session').OpenSession | null) =>
          t.importComplete({ importId, kekFile, ...(kekNew ? { kekNew } : {}), ...(confirm === true ? { confirmReplace: true } : {}) }, s, crypto.randomUUID());
        const r = (t.importNeedsSession(importId) ? await withSession(true, run) : await run(null)) as { ok: boolean };
        // Kasa degisti (replace basarili): eski oturum ve anahtarlar iptal; yeni ana parolayla yeniden acilir
        if (r.ok && kekNew !== undefined) await sessions.lock('REKEY');
        return r;
      })());
    }
    case 'UI_REKEY_BEGIN':
      return respond(withSession(true, async (s) => (await getTransfer()).rekeyBegin(s)));
    case 'UI_REKEY_COMPLETE': {
      const id = str(payload['rekeyId'], 64);
      const kek = str(payload['kek']);
      if (!id || !kek) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond((async () => {
        const r = (await withSession(true, async (s) => (await getTransfer()).rekeyComplete(s, id, kek, crypto.randomUUID()))) as { ok: boolean };
        if (r.ok) await sessions.lock('REKEY'); // eski anahtarla acik oturum kalmaz; yeni ana parolayla tekrar kilit acilir
        return r;
      })());
    }
    case 'UI_RECOVER_BEGIN':
      return respond(ready.then(async () => (secretOpsBlocked(await readPolicy()) ? { ok: false, code: 'POLICY_BLOCKED' } : (await getTransfer()).recoverBegin())));
    case 'UI_RECOVER_COMPLETE': {
      const id = str(payload['recoverId'], 64);
      const kek = str(payload['kek']);
      if (!id || !kek) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(ready.then(async () => (secretOpsBlocked(await readPolicy()) ? { ok: false, code: 'POLICY_BLOCKED' } : (await getTransfer()).recoverComplete(id, kek))));
    }
    case 'UI_RESET_BEGIN':
      return respond(ready.then(async () => (secretOpsBlocked(await readPolicy()) ? { ok: false, code: 'POLICY_BLOCKED' } : (await getTransfer()).resetBegin())));
    case 'UI_RESET_CONFIRM': {
      const id = str(payload['resetId'], 64);
      const phrase = typeof payload['phrase'] === 'string' ? (payload['phrase'] as string).slice(0, 32) : '';
      if (!id) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond((async () => {
        await ready;
        if (secretOpsBlocked(await readPolicy())) return { ok: false, code: 'POLICY_BLOCKED' };
        const r = (await (await getTransfer()).resetConfirm(id, phrase)) as { ok: boolean };
        if (r.ok) {
          await sessions.lock('MANUAL');
          await candidateStore.clear().catch(() => undefined);
        }
        return r;
      })());
    }
    case 'UI_RESET_TRUST':
      // Acik kullanici islemi; taze dogrulama ister
      return respond(withSession(true, async (session, lease) => {
        if (!(await lease())) return { ok: false, code: 'LOCKED' }; // trust sifirlama: commit sinirinda lease
        await (await deps()).trust.reset(session);
        return { ok: true };
      }));
    // ---- W05: kasa durumu, kurulum, kayitlar, ayarlar ----
    case 'UI_VAULT_STATE':
      return respond(
        (async () => {
          await ready;
          if (sessions.state === 'FAILED') return { ok: true, state: 'BOOTSTRAP_FAILED' };
          const policy = await readPolicy();
          if (secretOpsBlocked(policy)) return { ok: true, state: 'POLICY_BLOCKED', policyStatus: policy.status, disabled: policy.policy.disabled, errors: policy.errors };
          const insp = await (await getRepo()).inspect();
          if (insp.state === 'EMPTY') return { ok: true, state: 'NO_VAULT' };
          if (insp.state === 'RECOVERY_AVAILABLE') return { ok: true, state: 'RECOVERY_REQUIRED' };
          if (insp.state === 'BOTH_INVALID') return { ok: true, state: 'INVALID' };
          if (insp.state === 'UNSUPPORTED') return { ok: true, state: 'UNSUPPORTED' };
          const st = await sessions.status();
          return { ok: true, state: st.state === 'UNLOCKED' ? 'UNLOCKED' : 'LOCKED', ...(st.epochId ? { epochId: st.epochId } : {}) };
        })(),
      );
    case 'UI_SETUP_BEGIN':
      return respond(
        ready.then(async () => {
          if (secretOpsBlocked(await readPolicy())) return { ok: false, code: 'POLICY_BLOCKED' };
          return unlockService().then((u) => u.beginSetup(uiId));
        }),
      );
    case 'UI_SETUP_COMPLETE': {
      const attemptId = str(payload['attemptId']);
      const kek = str(payload['kek']);
      if (!attemptId || !kek) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(ready.then(() => unlockService()).then((u) => u.completeSetup(attemptId, kek)));
    }
    case 'UI_ENTRY_LIST':
      return respond(withSession(false, async (s, lease) => ({ ok: true, ...(await listEntries((await deps()).svc, s, lease)) })));
    case 'UI_ENTRY_GET': {
      const id = str(payload['id'], 64);
      if (!id) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(withSession(false, async (s, lease) => {
        const e = await getEntry((await deps()).svc, s, id, lease);
        return e ? { ok: true, entry: e } : { ok: false, code: 'NOT_FOUND' };
      }));
    }
    case 'UI_ENTRY_SAVE': {
      const input = parseEntryInput(payload['entry']);
      const opId = str(payload['opId'], 64);
      if (!input || !opId) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(withSession(false, async (s, lease) => {
        try {
          const r = await saveEntry((await deps()).svc, s, input, { opId, guard: lease });
          return { ok: true, ...r };
        } catch (e) {
          if (e instanceof EntryValidationError) return { ok: false, code: 'INVALID_ENTRY', errors: e.errors };
          throw e;
        }
      }));
    }
    case 'UI_ENTRY_DELETE': {
      const id = str(payload['id'], 64);
      const opId = str(payload['opId'], 64);
      if (!id || !opId) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(withSession(false, async (s, lease) => {
        const d = await deps();
        await deleteEntry(d.svc, s, id, { opId, guard: lease });
        // Silinen hesabin cihaz guvenleri de temizlenir (best-effort; kapsam degisimi zaten revizyonla gecersiz)
        const dev = await d.trust.load(s);
        if (dev.status === 'OK') {
          await d.trust.update(s, (st) => ({ trusts: st.trusts.filter((t) => t.entryId !== id), preferred: st.preferred.filter((p) => p.entryId !== id) })).catch(() => undefined);
        }
        return { ok: true };
      }));
    }
    case 'UI_ENTRY_REVEAL':
    case 'UI_ENTRY_COPY': {
      const id = str(payload['id'], 64);
      if (!id) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      const copy = msg.type === 'UI_ENTRY_COPY';
      return respond((async () => {
        await ready;
        if (copy) {
          // A113: politika + opsiyonel izin + taze dogrulama core'da; UI disindan RPC bunlari atlayamaz
          if (!(await readPolicy()).policy.allowClipboardCopy) return { ok: false, code: 'POLICY_BLOCKED' };
          if (!(await chrome.permissions.contains({ permissions: ['clipboardWrite'] }))) return { ok: false, code: 'NO_CLIPBOARD_PERMISSION' };
        }
        // Reveal ve kopyalama son 120 sn icinde ana parola dogrulamasi ister (FRESH_AUTH_MS)
        return withSession(true, async (s, lease) => {
          const pw = await revealPassword((await deps()).svc, s, id, lease); // sir karari noktasinda lease
          return pw === null ? { ok: false, code: 'NOT_FOUND' } : { ok: true, password: pw };
        });
      })());
    }
    case 'UI_SETTINGS_GET':
      return respond((async () => {
        await ready;
        const user = await loadUserLimits();
        const policy = await readPolicy();
        const out: Record<string, unknown> = {
          ok: true, user, effective: resolveLimits(user, policyLimits(policy)), defaults: DEFAULT_LIMITS, minimums: MIN_LIMITS,
          policyLimits: policyLimits(policy),
        };
        const g = await sessions.guard();
        if (g.ok) {
          try {
            out['autoFillEnabled'] = (await (await deps()).svc.read(g.session)).payload.preferences.autoFillEnabled;
          } finally {
            release(g.session);
          }
        }
        return out;
      })());
    case 'UI_SETTINGS_SET': {
      const idle = payload['idleSeconds'];
      const abs = payload['absoluteSeconds'];
      const af = payload['autoFillEnabled'];
      const okInt = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
      // Kullanici yalniz kisaltabilir: varsayilanin ustu ve alt sinirin alti reddedilir
      if ((idle !== undefined && !okInt(idle, MIN_LIMITS.idleSeconds, DEFAULT_LIMITS.idleSeconds)) ||
        (abs !== undefined && !okInt(abs, MIN_LIMITS.absoluteSeconds, DEFAULT_LIMITS.absoluteSeconds)) ||
        (af !== undefined && typeof af !== 'boolean')) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond((async () => {
        await ready;
        if (af !== undefined) {
          const r = await withSession(false, async (s, lease) => {
            await setAutoFillPreference((await deps()).svc, s, af as boolean, { opId: msg.requestId, guard: lease });
            return { ok: true };
          });
          if (!(r as { ok: boolean }).ok) return r;
        }
        if (idle !== undefined || abs !== undefined) {
          await saveUserLimits({ ...(idle !== undefined ? { idleSeconds: idle as number } : {}), ...(abs !== undefined ? { absoluteSeconds: abs as number } : {}) });
        }
        return { ok: true };
      })());
    }
    case 'UI_TRUST_LIST':
      return respond(withSession(false, async (s, lease) => {
        const d = await deps();
        const [dev, list] = await Promise.all([d.trust.load(s), listEntries(d.svc, s, lease)]);
        const titles = new Map(list.entries.map((e) => [e.id, e] as const));
        return {
          ok: true, deviceStatus: dev.status,
          trusts: dev.state.trusts.map((t) => {
            const e = titles.get(t.entryId);
            return { origin: t.origin, entryId: t.entryId, title: e?.title ?? null, source: t.source, stale: !e || e.scopeRevision !== t.scopeRevision };
          }),
        };
      }));
    case 'UI_TRUST_REMOVE': {
      const origin = str(payload['origin'], 300);
      const entryId = str(payload['entryId'], 64);
      if (!origin || !entryId) {
        sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
        return false;
      }
      return respond(withSession(false, async (s, lease) => {
        if (!(await lease())) return { ok: false, code: 'LOCKED' }; // trust mutasyonu: commit sinirinda lease
        await (await deps()).trust.update(s, (st) => ({
          trusts: st.trusts.filter((t) => !(t.origin === origin && t.entryId === entryId)),
          preferred: st.preferred.filter((p) => !(p.origin === origin && p.entryId === entryId)),
        }));
        return { ok: true };
      }));
    }
    case 'UI_POLICY_INFO':
      return respond((async () => {
        const p = await readPolicy();
        return {
          ok: true, status: p.status, errors: p.errors, blocked: secretOpsBlocked(p),
          policy: { disabled: p.policy.disabled, allowAutoFill: p.policy.allowAutoFill, allowExternalSites: p.policy.allowExternalSites,
            allowEncryptedExport: p.policy.allowEncryptedExport, allowClipboardCopy: p.policy.allowClipboardCopy,
            maxUnlockedSeconds: p.policy.maxUnlockedSeconds, idleLockSeconds: p.policy.idleLockSeconds,
            blockedOriginCount: p.policy.blockedOrigins.length, approvedOriginCount: p.policy.approvedAutoFillOrigins.length },
          clipboardPermission: await chrome.permissions.contains({ permissions: ['clipboardWrite'] }),
        };
      })());
    default:
      sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
      return false;
  }
});
