import { emptyDeviceState, type DeviceCtx, type DeviceState, openDeviceState, sealDeviceState, type TrustRecord } from './deviceState';
import { type Rng, randomBytes } from './bytes';
import { VaultError } from './errors';
import type { VaultRepository } from './repository';
import type { Entry } from './schema';

export type DeviceStatus = 'OK' | 'EMPTY' | 'CORRUPT';

export interface TrustSession extends DeviceCtx {
  dek: Uint8Array;
}

/**
 * Sifreli cihaz guven deposu (§7.4). Plaintext kalici allowlist/gecmis yok. Bozuk durum kasa parolalarini etkilemez;
 * cagiran CORRUPT iken otomatik doldurmayi kapatir. Guvenleri sifirlama yalniz acik kullanici islemidir (reset).
 */
export class DeviceTrustStore {
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly repo: VaultRepository,
    private readonly rng: Rng = randomBytes,
  ) {}

  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  async load(s: TrustSession): Promise<{ status: DeviceStatus; state: DeviceState; stateRevision: number | null }> {
    const rec = await this.repo.readDeviceState();
    if (!rec) return { status: 'EMPTY', state: emptyDeviceState(), stateRevision: null };
    try {
      const o = await openDeviceState(s.dek, { vaultId: s.vaultId, keyEpoch: s.keyEpoch }, rec.bytes);
      return { status: 'OK', state: o.state, stateRevision: o.stateRevision };
    } catch {
      return { status: 'CORRUPT', state: emptyDeviceState(), stateRevision: rec.stateRevision };
    }
  }

  /** CAS ile degistir; bozukken calismaz (sahte onay uretilmez). Cakismada bir kez yeniden dener. */
  update(s: TrustSession, fn: (st: DeviceState) => DeviceState): Promise<void> {
    return this.serial(async () => {
      for (let attempt = 0; attempt < 2; attempt++) {
        const cur = await this.load(s);
        if (cur.status === 'CORRUPT') throw new VaultError('INVALID_VAULT');
        const next = fn(structuredClone(cur.state));
        const rev = (cur.stateRevision ?? 0) + 1;
        const bytes = await sealDeviceState(s.dek, { vaultId: s.vaultId, keyEpoch: s.keyEpoch }, next, rev, this.rng);
        try {
          await this.repo.writeDeviceState(cur.stateRevision, bytes, rev);
          return;
        } catch (e) {
          if (attempt === 1 || !(e instanceof VaultError) || e.code !== 'CONFLICT') throw e;
        }
      }
    });
  }

  /** Acik kullanici islemi: guvenleri ve tercihleri sifirla (bozuk durumu da duzeltir). */
  reset(s: TrustSession): Promise<void> {
    return this.serial(async () => {
      const cur = await this.repo.readDeviceState();
      const rev = (cur?.stateRevision ?? 0) + 1;
      const bytes = await sealDeviceState(s.dek, { vaultId: s.vaultId, keyEpoch: s.keyEpoch }, emptyDeviceState(), rev, this.rng);
      await this.repo.writeDeviceState(cur?.stateRevision ?? null, bytes, rev);
    });
  }
}

export function addTrust(st: DeviceState, rec: TrustRecord): DeviceState {
  const rest = st.trusts.filter((t) => !(t.origin === rec.origin && t.entryId === rec.entryId));
  return { ...st, trusts: [...rest, rec] };
}

export function setPreferred(st: DeviceState, origin: string, entryId: string, scopeRevision: number): DeviceState {
  const rest = st.preferred.filter((p) => p.origin !== origin);
  return { ...st, preferred: [...rest, { origin, entryId, scopeRevision }] };
}

/** Silinen kayitlarin guven/tercih kayitlarini temizle (kapsam degisimi zaten scopeRevision ile gecersiz kilinir). */
export function pruneForEntries(st: DeviceState, entries: readonly Entry[]): DeviceState {
  const ids = new Set(entries.map((e) => e.id));
  return { trusts: st.trusts.filter((t) => ids.has(t.entryId)), preferred: st.preferred.filter((p) => ids.has(p.entryId)) };
}
