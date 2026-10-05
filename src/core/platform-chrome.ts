import type { Limits, OsIdleState, SessionPlatform, SessionRecord } from './session';
import { policyLimits } from '../domain/policy';
import { readPolicy } from './policy-chrome';
import { resolveLimits } from './session';

const SESSION_KEY = 'innova.session.v1';
const PREFS_KEY = 'innova.prefs.v1';
const ALARM = 'innova.session.enforce';

/** TRUSTED_CONTEXTS: content script local/session/managed alanlarina erisemez. Biri basarisizsa unlock kapanir. */
async function restrictAll(): Promise<void> {
  const level = { accessLevel: 'TRUSTED_CONTEXTS' } as const;
  await chrome.storage.session.setAccessLevel(level);
  await chrome.storage.local.setAccessLevel(level);
  // managed alani politika yokken bile erisim seviyesi ayarlanabilir; hata gizlenmez.
  await chrome.storage.managed.setAccessLevel(level);
}

export const chromePlatform: SessionPlatform = {
  now: () => Date.now(),
  getSession: async () => (await chrome.storage.session.get(SESSION_KEY))[SESSION_KEY],
  setSession: (record: SessionRecord) => chrome.storage.session.set({ [SESSION_KEY]: record }),
  clearSession: () => chrome.storage.session.remove(SESSION_KEY),
  restrictAccess: restrictAll,
  osIdleState: (idleSeconds): Promise<OsIdleState> => {
    chrome.idle.setDetectionInterval(Math.max(15, Math.floor(idleSeconds)));
    return chrome.idle.queryState(Math.max(15, Math.floor(idleSeconds))) as Promise<OsIdleState>;
  },
  scheduleAlarm: async (atMs) => {
    if (atMs === null) {
      await chrome.alarms.clear(ALARM);
      return;
    }
    await chrome.alarms.create(ALARM, { when: Math.max(atMs, Date.now() + 1000) });
  },
  randomHex: (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join(''),
};

export const ALARM_NAME = ALARM;

/** Kullanici tercihi (storage.local, yalniz kisaltir) + politika (W04'te storage.managed). */
export async function loadLimits(): Promise<Limits> {
  const raw = (await chrome.storage.local.get(PREFS_KEY))[PREFS_KEY] as Partial<Limits> | undefined;
  const user: Partial<Limits> = {};
  if (raw && typeof raw === 'object') {
    if (typeof raw.idleSeconds === 'number') user.idleSeconds = raw.idleSeconds;
    if (typeof raw.absoluteSeconds === 'number') user.absoluteSeconds = raw.absoluteSeconds;
  }
  return resolveLimits(user, policyLimits(await readPolicy())); // kullanici ve kurum yalniz kisaltir
}

/** Kullanici oturum suresi tercihleri (hassas degil). Yalniz kisaltma kabul edilir: degerler dogrulanir. */
export async function saveUserLimits(p: Partial<Limits>): Promise<void> {
  const cur = ((await chrome.storage.local.get(PREFS_KEY))[PREFS_KEY] ?? {}) as Partial<Limits>;
  await chrome.storage.local.set({ [PREFS_KEY]: { ...cur, ...p } });
}

export async function loadUserLimits(): Promise<Partial<Limits>> {
  const raw = (await chrome.storage.local.get(PREFS_KEY))[PREFS_KEY] as Partial<Limits> | undefined;
  const out: Partial<Limits> = {};
  if (raw && typeof raw === 'object') {
    if (typeof raw.idleSeconds === 'number') out.idleSeconds = raw.idleSeconds;
    if (typeof raw.absoluteSeconds === 'number') out.absoluteSeconds = raw.absoluteSeconds;
  }
  return out;
}
