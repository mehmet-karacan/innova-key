/** §9.4: host izinleri <-> dinamik content script kayitlari. Saf mantik; chrome API'si adaptorde. */

export const CORPORATE_PATTERN = 'https://*.innova.com.tr/*';
const SINGLE_HOST = /^https:\/\/((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+)\/\*$/;

export interface ScriptReg {
  id: string;
  matches: string[];
  js: string[];
  runAt: 'document_idle';
  persistAcrossSessions: true;
  allFrames: true;
  world: 'ISOLATED';
}

export interface RegisteredScript {
  id: string;
  matches?: string[] | undefined;
  allFrames?: boolean | undefined;
}

/** Tam tek host deseni (https://host/*) veya kurumsal desen; baska hicbir desen kayit uretmez. */
export function isSafePattern(p: string): boolean {
  return p === CORPORATE_PATTERN || (SINGLE_HOST.test(p) && !p.startsWith('https://*'));
}

/** Genis kume: tum siteler / joker. Kullaniciya uyari olarak gosterilir; kayit uretmez. */
export function findBroadGrants(patterns: readonly string[]): string[] {
  return patterns.filter((p) => {
    if (isSafePattern(p)) return false;
    if (p === '<all_urls>') return true;
    const m = /^(?:\*|[a-z][a-z0-9+.-]*):\/\/([^/]*)\//.exec(p); // scheme://host/path
    return m ? m[1]!.includes('*') : true; // ayristirilamayan desen guvenli sayilmaz
  });
}

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export const scriptIdFor = (pattern: string): string => `innova-cs-${fnv1a(pattern)}`;

export function desiredRegistrations(grantedPatterns: readonly string[]): ScriptReg[] {
  const uniq = [...new Set(grantedPatterns.filter(isSafePattern))].sort();
  return uniq.map((p) => ({
    id: scriptIdFor(p), matches: [p], js: ['content.js'], runAt: 'document_idle', persistAcrossSessions: true, allFrames: true, world: 'ISOLATED',
  }));
}

/** Idempotent uzlastirma: mevcut ve ayni olan kayda dokunulmaz; bizim onekli ama istenmeyenler kaldirilir; duplicate olusmaz. */
export function diffRegistrations(desired: readonly ScriptReg[], registered: readonly RegisteredScript[]): { register: ScriptReg[]; unregister: string[] } {
  const have = new Map(registered.filter((r) => r.id.startsWith('innova-cs-')).map((r) => [r.id, r]));
  const want = new Map(desired.map((d) => [d.id, d]));
  const unregister: string[] = [];
  const register: ScriptReg[] = [];
  for (const [id, r] of have) {
    const w = want.get(id);
    if (!w || JSON.stringify(r.matches ?? []) !== JSON.stringify(w.matches) || (r.allFrames !== undefined && r.allFrames !== w.allFrames)) unregister.push(id); // eski kayit (allFrames=false) yeniden kaydedilir
  }
  for (const [id, w] of want) {
    const r = have.get(id);
    if (!r || unregister.includes(id)) register.push(w);
  }
  return { register, unregister };
}
