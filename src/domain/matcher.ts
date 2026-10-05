import type { DeviceState } from '../vault/deviceState';
import type { Entry, Scope } from '../vault/schema';
import { type Policy } from './policy';
import { isCorporateHost, normalizeUrl, type NormalizeOptions, type UrlReject } from './url';

export type Tier = 'EXACT_PATH' | 'EXACT_ORIGIN' | 'CORPORATE_INNOVA';
const RANK: Record<Tier, number> = { EXACT_PATH: 0, EXACT_ORIGIN: 1, CORPORATE_INNOVA: 2 };

export interface Candidate {
  entryId: string;
  title: string;
  tier: Tier;
  /** Eslesen kuralin usernameOverride'i varsa o; yoksa kaydin kullanici adi. Yalniz kendi kuralinda gecerli. */
  username: string;
  scopeRevision: number;
  entryAutoFill: boolean;
}

export type AutoDecision =
  | { decision: 'FILL'; entryId: string; via: 'USER_TRUST' | 'POLICY_APPROVED' }
  | { decision: 'NEEDS_TRUST'; entryId: string }
  | { decision: 'AMBIGUOUS'; entryIds: string[] }
  | { decision: 'ENTRY_VETO'; entryId: string }
  | { decision: 'DISABLED'; reason: 'POLICY' | 'GLOBAL' }
  | { decision: 'NONE' };

export type MatchResult =
  | { kind: 'UNSUPPORTED'; reason: UrlReject }
  | { kind: 'POLICY_BLOCKED'; reason: 'DISABLED' | 'EXTERNAL_SITES' }
  | { kind: 'DENIED_ORIGIN' }
  | { kind: 'NO_MATCH'; origin: string }
  | { kind: 'MATCH'; origin: string; tier: Tier; candidates: Candidate[]; manualCandidates: Candidate[]; auto: AutoDecision };

export interface MatchContext {
  entries: readonly Entry[];
  device: DeviceState;
  policy: Policy;
  /** Kasa tercihi: global otomatik doldurma. */
  globalAutoFill: boolean;
  /** Yalniz test yapilandirmasi. */
  normalize?: NormalizeOptions;
}

interface Hit {
  entry: Entry;
  scope: Scope;
  tier: Tier;
}

function scopeTier(scope: Scope, origin: string, pathname: string, host: string, port: string): Tier | null {
  switch (scope.type) {
    case 'EXACT_PATH':
      return scope.origin === origin && scope.pathname === pathname ? 'EXACT_PATH' : null;
    case 'EXACT_ORIGIN':
      return scope.origin === origin ? 'EXACT_ORIGIN' : null;
    case 'CORPORATE_INNOVA':
      return isCorporateHost(host, port) ? 'CORPORATE_INNOVA' : null;
  }
}

function toCandidate(h: Hit): Candidate {
  const override = h.scope.type === 'CORPORATE_INNOVA' ? undefined : h.scope.usernameOverride;
  return {
    entryId: h.entry.id, title: h.entry.title, tier: h.tier, username: override ?? h.entry.username,
    scopeRevision: h.entry.scopeRevision, entryAutoFill: h.entry.autoFillEnabled,
  };
}

/** Bir kaydin en ozgul eslesmesi (ayni kayit birden cok kuralla eslesirse). */
function bestPerEntry(hits: Hit[]): Hit[] {
  const best = new Map<string, Hit>();
  for (const h of hits) {
    const cur = best.get(h.entry.id);
    if (!cur || RANK[h.tier] < RANK[cur.tier]) best.set(h.entry.id, h);
  }
  return [...best.values()];
}

/**
 * Karar sirasi (§9.3): policy/global/device/entry veto -> EXACT_PATH -> EXACT_ORIGIN -> CORPORATE_INNOVA.
 * En ozgul katman degerlendirilir; devre disi veya belirsiz ozel kayittan genel hesaba dusulmez.
 * Kesif tek basina otomatik ifsa yetkisi degildir: cihaz guveni (veya tam-origin politika onayi) gerekir.
 */
export function matchSite(pageUrl: string, ctx: MatchContext): MatchResult {
  const n = normalizeUrl(pageUrl, ctx.normalize);
  if (!n.ok) return { kind: 'UNSUPPORTED', reason: n.reason };
  const { origin, host, port, pathname } = n.url;
  const { policy } = ctx;

  // Politika vetolari: hicbir ozgullukle asilmaz; manuel sir verme dahil
  if (policy.disabled) return { kind: 'POLICY_BLOCKED', reason: 'DISABLED' };
  if (policy.blockedOrigins.includes(origin)) return { kind: 'DENIED_ORIGIN' };
  if (!policy.allowExternalSites && !isCorporateHost(host, port)) return { kind: 'POLICY_BLOCKED', reason: 'EXTERNAL_SITES' };

  const hits: Hit[] = [];
  for (const entry of ctx.entries) {
    for (const scope of entry.scopes) {
      const tier = scopeTier(scope, origin, pathname, host, port);
      if (tier) hits.push({ entry, scope, tier });
    }
  }
  const per = bestPerEntry(hits);
  if (per.length === 0) return { kind: 'NO_MATCH', origin };

  const topRank = Math.min(...per.map((h) => RANK[h.tier]));
  const top = per.filter((h) => RANK[h.tier] === topRank);
  const tier = top[0]!.tier;
  const manual = [...per].sort((a, b) => RANK[a.tier] - RANK[b.tier] || a.entry.title.localeCompare(b.entry.title, 'en')).map(toCandidate);
  const candidates = top.map(toCandidate);

  return { kind: 'MATCH', origin, tier, candidates, manualCandidates: manual, auto: decideAuto(origin, top, ctx) };
}

function decideAuto(origin: string, top: Hit[], ctx: MatchContext): AutoDecision {
  if (!ctx.policy.allowAutoFill) return { decision: 'DISABLED', reason: 'POLICY' };
  if (!ctx.globalAutoFill) return { decision: 'DISABLED', reason: 'GLOBAL' };

  // Birden fazla esit uygun kayit: yalniz gecerli (origin+entry+guncel scopeRevision) varsayilan secilir
  let chosen: Hit | undefined;
  if (top.length === 1) {
    chosen = top[0];
  } else {
    const pref = ctx.device.preferred.find(
      (p) => p.origin === origin && top.some((h) => h.entry.id === p.entryId && h.entry.scopeRevision === p.scopeRevision),
    );
    chosen = pref ? top.find((h) => h.entry.id === pref.entryId) : undefined;
    if (!chosen) return { decision: 'AMBIGUOUS', entryIds: top.map((h) => h.entry.id) }; // rastgele/ilk/son kullanilan secilmez
  }
  if (!chosen) return { decision: 'NONE' };
  if (!chosen.entry.autoFillEnabled) return { decision: 'ENTRY_VETO', entryId: chosen.entry.id }; // genele dusulmez

  const trusted = ctx.device.trusts.some(
    (t) => t.origin === origin && t.entryId === chosen.entry.id && t.scopeRevision === chosen.entry.scopeRevision,
  );
  if (trusted) return { decision: 'FILL', entryId: chosen.entry.id, via: 'USER_TRUST' };
  // Kurumsal exact HTTPS origin onayi: kullanici adimini kaldirir ama scope ve diger kapilar aynen gecerli
  if (ctx.policy.approvedAutoFillOrigins.includes(origin)) return { decision: 'FILL', entryId: chosen.entry.id, via: 'POLICY_APPROVED' };
  return { decision: 'NEEDS_TRUST', entryId: chosen.entry.id };
}
