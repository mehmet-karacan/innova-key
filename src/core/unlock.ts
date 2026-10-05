import { b64decStrict, b64enc, equalBytes } from '../vault/bytes';
import { openVaultWithKek } from '../vault/crypto';
import { VaultError } from '../vault/errors';
import { parseEnvelope } from '../vault/format';
import type { VaultRepository } from '../vault/repository';
import type { AttemptCode, SessionManager } from './session';

export type BeginResult =
  | { ok: true; attemptId: string; salt: string; mode: 'unlock' | 'reauth' }
  | { ok: false; code: AttemptCode | 'NO_VAULT' | 'INVALID_VAULT' | 'RECOVERY_REQUIRED' | 'LOCKED' };

export type CompleteResult =
  | { ok: true; epochId: string }
  | { ok: false; code: AttemptCode | 'AUTH_FAILED' | 'INVALID_VAULT' | 'CONFLICT' };

/**
 * Core tarafinda unlock: ana parola buraya hic gelmez. UI worker'i KEK uretir; KEK yalniz kayitli, tek kullanimlik
 * denemeyle gelir. Basarisiz/eski/iptal edilmis denemeler oturumu acamaz (A050/A051).
 */
export class UnlockService {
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
      return { ok: false, code: insp.state === 'RECOVERY_AVAILABLE' ? 'RECOVERY_REQUIRED' : 'INVALID_VAULT' };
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
      if (e instanceof VaultError && e.code === 'AUTH_FAILED') return { ok: false, code: 'AUTH_FAILED' }; // yazim yok, reset yok
      return { ok: false, code: 'INVALID_VAULT' };
    } finally {
      kek?.fill(0);
    }
  }
}
