import { type Rng, randomBytes } from './bytes';
import { createVault, type Kdf, openVault, openWithDek, sealRevision } from './crypto';
import { VaultError } from './errors';
import { parseEnvelope } from './format';
import type { CommitStatus, VaultRepository } from './repository';
import { emptyPayload, type Payload } from './schema';

export interface Session {
  dek: Uint8Array;
  vaultId: string;
  keyEpoch: number;
}

export interface MutateOptions {
  /** Islem kimligi: commit sonrasi cevap kaybolursa ayni opId ile retry duplicate uretmez. */
  opId: string;
  /** Kilit/epoch denetimi; encrypt sonrasi ve commit oncesi cagrilir (false => LOCKED, commit yok).
   *  Asenkron da olabilir: lease baglami (oturum nesli + kilit nesli) commit karar noktasinda dogrulanir (F01/F05). */
  guard?: () => boolean | Promise<boolean>;
}

/** Tek yazici: tum mutation'lar bu siraya girer (Promise zinciri). */
export class VaultService {
  private chain: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly repo: VaultRepository,
    private readonly kdf: Kdf,
    private readonly rng: Rng = randomBytes,
  ) {}

  private exclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Yalniz depo tamamen bossa; var olan kasanin uzerine yazmaz. */
  create(master: string, payload: Payload = emptyPayload()): Promise<Session> {
    return this.exclusive(async () => {
      if ((await this.repo.inspect()).state !== 'EMPTY') throw new VaultError('CONFLICT');
      const { bytes, dek } = await createVault({ master, payload, kdf: this.kdf, rng: this.rng });
      const parsed = parseEnvelope(bytes);
      await this.repo.commit({ expectedRevision: null, newBytes: bytes, opId: crypto.randomUUID() });
      return { dek, vaultId: parsed.header.vaultId, keyEpoch: parsed.header.keyEpoch };
    });
  }

  /** Salt-okunur: yanlis parola hicbir sey yazmaz, reset tetiklemez (A016/A036). */
  async unlock(master: string): Promise<Session> {
    const cur = await this.repo.readCurrent();
    if (!cur) throw new VaultError('NO_VAULT');
    const u = await openVault(cur.bytes, master, this.kdf);
    return { dek: u.dek, vaultId: u.parsed.header.vaultId, keyEpoch: u.parsed.header.keyEpoch };
  }

  async read(session: Session, guard?: () => boolean | Promise<boolean>): Promise<{ payload: Payload; revision: number }> {
    if (guard && !(await guard())) throw new VaultError('LOCKED');
    const cur = await this.repo.readCurrent();
    if (!cur) throw new VaultError('NO_VAULT');
    const { payload, parsed } = await openWithDek(cur.bytes, session.dek);
    this.assertSession(session, parsed.header.vaultId, parsed.header.keyEpoch);
    if (guard && !(await guard())) throw new VaultError('LOCKED'); // kilitten sonra plaintext donmez
    return { payload, revision: parsed.revision };
  }

  private assertSession(s: Session, vaultId: string, keyEpoch: number): void {
    if (s.vaultId !== vaultId || s.keyEpoch !== keyEpoch) throw new VaultError('CONFLICT');
  }

  mutate(session: Session, fn: (p: Payload) => Payload, opts: MutateOptions): Promise<CommitStatus> {
    return this.exclusive(async () => {
      const guard = opts.guard ?? (() => true);
      if (!(await guard())) throw new VaultError('LOCKED');
      const cur = await this.repo.readCurrent();
      if (!cur) throw new VaultError('NO_VAULT');
      if (cur.opId === opts.opId) return 'ALREADY_APPLIED';
      const { payload, parsed } = await openWithDek(cur.bytes, session.dek);
      this.assertSession(session, parsed.header.vaultId, parsed.header.keyEpoch);
      const next = fn(structuredClone(payload));
      const bytes = await sealRevision(parsed, session.dek, next, this.rng); // IDB transaction disinda
      if (!(await guard())) throw new VaultError('LOCKED'); // prepare -> encrypt -> commit arasi kilit/epoch degisimi
      return this.repo.commit({ expectedRevision: cur.revision, newBytes: bytes, opId: opts.opId });
    });
  }
}
