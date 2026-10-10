import { b64decStrict, b64enc, equalBytes } from '../vault/bytes';
import { createVaultWithKek, openVaultWithKek } from '../vault/crypto';
import { emptyPayload } from '../vault/schema';
import { randomBytes } from '../vault/bytes';
import { VaultError } from '../vault/errors';
import { parseEnvelope } from '../vault/format';
import type { VaultRepository } from '../vault/repository';
import type { AttemptCode, SessionManager } from './session';

export type BeginResult =
  | { ok: true; attemptId: string; salt: string; mode: 'unlock' | 'reauth' }
  | { ok: false; code: AttemptCode | 'NO_VAULT' | 'INVALID_VAULT' | 'RECOVERY_REQUIRED' | 'UNSUPPORTED_FORMAT' | 'LOCKED' };

export type CompleteResult =
  | { ok: true; epochId: string }
  | { ok: false; code: AttemptCode | 'AUTH_FAILED' | 'VAULT_CORRUPT' | 'INVALID_VAULT' | 'CONFLICT' };

/**
 * Core tarafinda unlock: ana parola buraya hic gelmez. UI worker'i KEK uretir; KEK yalniz kayitli, tek kullanimlik
 * denemeyle gelir. Basarisiz/eski/iptal edilmis denemeler oturumu acamaz (A050/A051).
 */
export class UnlockService {
  private static pendingSetup: { attemptId: string; salt: Uint8Array; vaultId: string } | null = null;

  constructor(
    private readonly repo: VaultRepository,
    private readonly sessions: SessionManager,
  ) {}

  async begin(uiId: string, mode: 'unlock' | 'reauth'): Promise<BeginResult> {
    if (mode === 'reauth') {
      const g = await this.sessions.guard();
      if (!g.ok) return { ok: false, code: 'LOCKED' };
    }
    const cur = await this.repo.readCurrent();
    if (!cur) {
      const insp = await this.repo.inspect();
      return { ok: false, code: insp.state === 'EMPTY' ? 'NO_VAULT' : 'RECOVERY_REQUIRED' };
    }
    let parsed;
    try {
      parsed = parseEnvelope(cur.bytes);
    } catch {
      const insp = await this.repo.inspect();
      return { ok: false, code: insp.state === 'RECOVERY_AVAILABLE' ? 'RECOVERY_REQUIRED' : insp.state === 'UNSUPPORTED' ? 'UNSUPPORTED_FORMAT' : 'INVALID_VAULT' };
    }
    const r = this.sessions.beginUnlock(uiId, mode, { vaultId: parsed.header.vaultId, keyEpoch: parsed.header.keyEpoch });
    if ('code' in r) return { ok: false, code: r.code };
    return { ok: true, attemptId: r.attemptId, salt: b64enc(parsed.salt), mode };
  }

  async complete(attemptId: string, kekB64: string): Promise<CompleteResult> {
    const meta = this.sessions.attemptMeta(attemptId);
    if (!meta) return { ok: false, code: 'STALE_ATTEMPT' };
    let kek: Uint8Array | null = null;
    try {
      kek = b64decStrict(kekB64);
      const cur = await this.repo.readCurrent();
      if (!cur) return { ok: false, code: 'INVALID_VAULT' };
      const parsed = parseEnvelope(cur.bytes);
      // Kasa begin ile complete arasinda degistiyse (rekey/import) bu deneme gecersiz
      if (parsed.header.vaultId !== meta.vaultId || parsed.header.keyEpoch !== meta.keyEpoch) return { ok: false, code: 'CONFLICT' };
      const u = await openVaultWithKek(cur.bytes, kek);
      if (!equalBytes(u.parsed.salt, parsed.salt)) return { ok: false, code: 'CONFLICT' };
      const r = await this.sessions.completeUnlock(attemptId, { dek: u.dek, vaultId: meta.vaultId, keyEpoch: meta.keyEpoch });
      u.dek.fill(0);
      return 'epochId' in r ? { ok: true, epochId: r.epochId } : { ok: false, code: r.code };
    } catch (e) {
      // F04: VAULT_CORRUPT (unwrap OK, payload tag/sema bozuk) teshisi kaybolmasin: yanlis parola (AUTH_FAILED)
      // ile veri bozugu ayirt edilir; ikisi de yazim yapmaz, reset tetiklemez
      if (e instanceof VaultError && (e.code === 'AUTH_FAILED' || e.code === 'VAULT_CORRUPT')) return { ok: false, code: e.code };
      return { ok: false, code: 'INVALID_VAULT' };
    } finally {
      kek?.fill(0);
    }
  }

  /** Ilk kurulum: yalniz depo tamamen bossa. Salt ve vaultId core'da uretilir; ana parola core'a hic gelmez. */
  async beginSetup(uiId: string): Promise<{ ok: true; attemptId: string; salt: string } | { ok: false; code: string }> {
    if ((await this.repo.inspect()).state !== 'EMPTY') return { ok: false, code: 'CONFLICT' };
    const salt = randomBytes(16);
    const vaultId = crypto.randomUUID();
    const r = this.sessions.beginUnlock(uiId, 'unlock', { vaultId, keyEpoch: 1 });
    if ('code' in r) return { ok: false, code: r.code };
    UnlockService.pendingSetup = { attemptId: r.attemptId, salt, vaultId };
    return { ok: true, attemptId: r.attemptId, salt: b64enc(salt) };
  }

  async completeSetup(attemptId: string, kekB64: string): Promise<CompleteResult> {
    const meta = this.sessions.attemptMeta(attemptId);
    const pending = UnlockService.pendingSetup;
    if (!meta || !pending || pending.attemptId !== attemptId) return { ok: false, code: 'STALE_ATTEMPT' };
    UnlockService.pendingSetup = null;
    let kek: Uint8Array | null = null;
    try {
      kek = b64decStrict(kekB64);
      const { bytes, dek } = await createVaultWithKek({ kek, salt: pending.salt, payload: emptyPayload(), vaultId: pending.vaultId });
      try {
        await this.repo.commit({ expectedRevision: null, newBytes: bytes, opId: crypto.randomUUID() });
      } catch (e) {
        dek.fill(0);
        return { ok: false, code: e instanceof VaultError && e.code === 'CONFLICT' ? 'CONFLICT' : 'INVALID_VAULT' };
      }
      const r = await this.sessions.completeUnlock(attemptId, { dek, vaultId: pending.vaultId, keyEpoch: 1 });
      dek.fill(0);
      return 'epochId' in r ? { ok: true, epochId: r.epochId } : { ok: false, code: r.code };
    } catch {
      return { ok: false, code: 'INVALID_VAULT' };
    } finally {
      kek?.fill(0);
    }
  }
}
