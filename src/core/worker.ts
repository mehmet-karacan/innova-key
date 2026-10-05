import { secretOpsBlocked } from '../domain/policy';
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

// Baslatma bitmeden sir istekleri kabul edilmez (A056): her isleyici `ready`yi bekler, bootstrap basarisizsa fail-closed.
const sessions = new SessionManager(chromePlatform, {
  limits: loadLimits,
  // Kill switch veya bozuk/okunamayan politika: yeni sir islemleri kesilir, oturum kilitlenir (veri silinmez)
  policyBlocked: async () => secretOpsBlocked(await readPolicy()),
  onLock: async (reason) => {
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
const deps = async () => {
  const repo = await getRepo();
  return { svc: new VaultService(repo, noKdf), trust: new DeviceTrustStore(repo) };
};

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
});
// Tarayici acilisi, guncelleme ve reload: oturum zaten silinir; ayrica acikca temizle ve izin/script kayitlarini uzlastir.
chrome.runtime.onStartup.addListener(() => void ready.then(() => sessions.lock('STARTUP')).then(reconcileContentScripts));
chrome.runtime.onInstalled.addListener(() => void ready.then(() => sessions.lock('STARTUP')).then(reconcileContentScripts));
// A073: izin degisince dinamik kayitlar uzlastirilir; acikken izni kalkan origin'lerin guveni silinir (A074)
const onPermissionChange = () =>
  void reconcileContentScripts()
    .then(() => ready)
    .then(async () => {
      const g = await sessions.guard();
      if (!g.ok) return;
      try {
        const d = await deps();
        await pruneUnpermitted({ trust: d.trust, session: g.session }, (origin) => hasHostPermission(`${origin}/`));
      } finally {
        release(g.session);
      }
    })
    .catch(() => undefined);
// Her worker acilisinda idempotent uzlastirma: kayitlar kalici oldugundan ayni sonuc, duplicate yok
void reconcileContentScripts().catch(() => undefined);
chrome.permissions.onAdded.addListener(onPermissionChange);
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
      hasHostPermission(sender.url ?? '').then((granted) => {
        if (!granted) return { ok: false, code: 'PERMISSION_DENIED' };
        if (msg.type === 'CS_HELLO') return { ok: true, documentId: sender.documentId };
        return { ok: false, code: 'INVALID_MESSAGE' };
      }),
    );
  }

  /** Acik oturum + (isteniyorsa) taze dogrulama; UI etkinligi sayilir. */
  const withSession = async <T>(fresh: boolean, fn: (s: import('./session').OpenSession) => Promise<T>) => {
    await ready;
    const g = await sessions.guard({ activity: true, fresh });
    if (!g.ok) return { ok: false, code: g.code };
    try {
      return await fn(g.session);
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
      return respond(tabUrl(payload['tabId']).then(async (url): Promise<object> => (url ? await siteInfo(url) : { ok: false, code: 'NO_TAB_ACCESS' })));
    case 'UI_SITE_STATUS':
      return respond(
        tabUrl(payload['tabId']).then(async (url) => {
          if (!url) return { ok: false, code: 'NO_TAB_ACCESS' };
          return withSession(false, async (session) => {
            const d = await deps();
            const view = await resolveSite({ ...d, policy: await readPolicy(), session }, url);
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
          return withSession(false, async (session) => {
            const d = { ...(await deps()), policy: await readPolicy(), session };
            const r = msg.type === 'UI_TRUST_ORIGIN' ? await trustOrigin(d, url, entryId, payload['makeDefault'] === true) : await setDefaultAccount(d, url, entryId);
            return r === 'OK' ? { ok: true } : { ok: false, code: r };
          });
        }),
      );
    }
    case 'UI_RESET_TRUST':
      // Acik kullanici islemi; taze dogrulama ister
      return respond(withSession(true, async (session) => {
        await (await deps()).trust.reset(session);
        return { ok: true };
      }));
    default:
      sendResponse({ ok: false, code: 'INVALID_MESSAGE' });
      return false;
  }
});
