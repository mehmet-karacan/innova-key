import { matchSite, type MatchResult } from '../domain/matcher';
import { secretOpsBlocked, type PolicyState } from '../domain/policy';
import { type NormalizeOptions } from '../domain/url';
import type { DeviceStatus, DeviceTrustStore, TrustSession } from '../vault/trust';
import { addTrust, setPreferred } from '../vault/trust';
import type { VaultService } from '../vault/service';
import { VaultError } from '../vault/errors';

export interface SiteDeps {
  svc: VaultService;
  trust: DeviceTrustStore;
  policy: PolicyState;
  session: TrustSession;
  normalize?: NormalizeOptions;
  /** Lease: mutasyon (trust yazimi) karar noktasinda kilit/epoch dogrulamasi (F05). */
  lease?: () => Promise<boolean>;
}

export interface SiteView {
  result: MatchResult;
  deviceStatus: DeviceStatus;
  /** Otomatik doldurma bu cihazda kapali mi (bozuk cihaz durumu / politika)? */
  autoFillDisabled: boolean;
}

/**
 * Sayfa URL'sini core'un kendi okudugu degerden cozer (payload'daki URL yetki kaynagi degildir).
 * Cihaz durumu bozuksa otomatik doldurma kapatilir; kasa parolalari etkilenmez ve sahte onay uretilmez.
 */
export async function resolveSite(deps: SiteDeps, url: string): Promise<SiteView> {
  if (secretOpsBlocked(deps.policy)) {
    return { result: { kind: 'POLICY_BLOCKED', reason: 'DISABLED' }, deviceStatus: 'OK', autoFillDisabled: true };
  }
  const { payload } = await deps.svc.read({ dek: deps.session.dek, vaultId: deps.session.vaultId, keyEpoch: deps.session.keyEpoch }, deps.lease);
  const dev = await deps.trust.load(deps.session);
  const corrupt = dev.status === 'CORRUPT';
  const result = matchSite(url, {
    entries: payload.entries,
    device: dev.state,
    policy: deps.policy.policy,
    globalAutoFill: payload.preferences.autoFillEnabled && !corrupt,
    ...(deps.normalize ? { normalize: deps.normalize } : {}),
  });
  return { result, deviceStatus: dev.status, autoFillDisabled: corrupt || !payload.preferences.autoFillEnabled };
}

/**
 * Kullanici acik eylemiyle bu origin + hesap icin otomatik doldurma guveni verir. Hesap, o sayfanin en ozgul
 * aday kumesinde olmali (kapsami uymayan veya vetolu kayda guven yazilmaz).
 */
export async function trustOrigin(deps: SiteDeps, url: string, entryId: string, makeDefault = false): Promise<'OK' | 'NOT_ELIGIBLE'> {
  const view = await resolveSite(deps, url);
  if (view.deviceStatus === 'CORRUPT') throw new VaultError('INVALID_VAULT'); // once acik sifirlama gerekir
  const r = view.result;
  if (r.kind !== 'MATCH') return 'NOT_ELIGIBLE';
  const cand = r.candidates.find((c) => c.entryId === entryId);
  if (!cand || !cand.entryAutoFill) return 'NOT_ELIGIBLE';
  if (deps.lease && !(await deps.lease())) throw new VaultError('LOCKED');
  await deps.trust.update(deps.session, (st) => {
    let next = addTrust(st, { origin: r.origin, entryId, scopeRevision: cand.scopeRevision, source: 'USER' });
    if (makeDefault) next = setPreferred(next, r.origin, entryId, cand.scopeRevision);
    return next;
  });
  return 'OK';
}

export async function setDefaultAccount(deps: SiteDeps, url: string, entryId: string): Promise<'OK' | 'NOT_ELIGIBLE'> {
  const view = await resolveSite(deps, url);
  if (view.deviceStatus === 'CORRUPT') throw new VaultError('INVALID_VAULT');
  const r = view.result;
  if (r.kind !== 'MATCH') return 'NOT_ELIGIBLE';
  const cand = r.candidates.find((c) => c.entryId === entryId);
  if (!cand) return 'NOT_ELIGIBLE';
  if (deps.lease && !(await deps.lease())) throw new VaultError('LOCKED');
  await deps.trust.update(deps.session, (st) => setPreferred(st, r.origin, entryId, cand.scopeRevision));
  return 'OK';
}

/**
 * A074: tarayici izni kaldirilmis origin'lerin guven/tercih kayitlari silinir; izin sonradan geri verilse bile eski
 * onay kendiliginden canlanmaz (kullanici yeniden guven verir). Kilitliyken calisamaz; bir sonraki acilista/cozumde uygulanir.
 */
export async function pruneUnpermitted(
  deps: Pick<SiteDeps, 'trust' | 'session'> & { lease?: () => Promise<boolean> },
  hasPermission: (origin: string) => Promise<boolean>,
): Promise<number> {
  const cur = await deps.trust.load(deps.session);
  if (cur.status !== 'OK') return 0;
  const origins = new Set([...cur.state.trusts.map((t) => t.origin), ...cur.state.preferred.map((p) => p.origin)]);
  const dead = new Set<string>();
  for (const o of origins) if (!(await hasPermission(o))) dead.add(o);
  if (dead.size === 0) return 0;
  if (deps.lease && !(await deps.lease())) throw new VaultError('LOCKED');
  await deps.trust.update(deps.session, (st) => ({
    trusts: st.trusts.filter((t) => !dead.has(t.origin)),
    preferred: st.preferred.filter((p) => !dead.has(p.origin)),
  }));
  return dead.size;
}
