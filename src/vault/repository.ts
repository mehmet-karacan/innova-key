import { equalBytes } from './bytes';
import { LIMITS } from './constants';
import { VaultError } from './errors';
import { parseEnvelope } from './format';

const DB_NAME = 'innova-anahtar';
const DB_VERSION = 1;
const SCHEMA_VERSION = 1;

type Slot = 'current' | 'previous' | 'corrupt' | 'corrupt2';

/** Yalniz hassas olmayan alanlar acik: vaultId zaten header'da aciktir. Icerik bayt'lari sifrelidir. */
interface SnapshotRecord {
  slot: Slot;
  bytes: Uint8Array;
  revision: number;
  keyEpoch: number;
  vaultId: string;
  opId: string | null;
}
interface DeviceRecord {
  key: 'state';
  bytes: Uint8Array;
  stateRevision: number;
}

export type CommitStatus = 'COMMITTED' | 'ALREADY_APPLIED';

/** Kasa degisimi ile AYNI transaction'da cihaz durumuna uygulanacak islem (yari uygulanmis hal olmaz). */
export type DeviceStateOp =
  | { kind: 'clear' }
  | { kind: 'write'; expectedRevision: number | null; bytes: Uint8Array; stateRevision: number };

export interface CommitExtras {
  /** Eski current 'previous' yerine 'corrupt' slotuna tasinir; mevcut previous korunur (current bozukken kurtarma yolunu bozmamak icin). */
  quarantineCurrent?: boolean;
  /** Rekey: eski ana parolayla acilabilen onceki anlik goruntu kalmaz. */
  dropPrevious?: boolean;
  deviceState?: DeviceStateOp;
}
export type InspectState = 'EMPTY' | 'OK' | 'RECOVERY_AVAILABLE' | 'BOTH_INVALID' | 'UNSUPPORTED';

function mapError(e: unknown): VaultError {
  if (e instanceof VaultError) return e;
  const name = (e as { name?: string } | null)?.name;
  if (name === 'QuotaExceededError') return new VaultError('QUOTA');
  if (name === 'VersionError') return new VaultError('UNSUPPORTED_SCHEMA');
  return new VaultError('INVALID_VAULT');
}

function openDb(factory: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = factory.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('snapshots', { keyPath: 'slot' });
      db.createObjectStore('deviceState', { keyPath: 'key' });
      const meta = db.createObjectStore('meta', { keyPath: 'key' });
      meta.put({ key: 'schema', version: SCHEMA_VERSION });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(mapError(req.error));
    req.onblocked = () => reject(new VaultError('CONFLICT'));
  });
}

const reqP = <T>(r: IDBRequest<T>): Promise<T> =>
  new Promise((res, rej) => {
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(mapError(r.error));
  });

/** Gecerli mi / daha yeni-desteklenmeyen mi / bozuk mu. Desteklenmeyen biçim bozuk sayilmaz: veri yazilmaz, kurtarma sunulmaz (A156). */
function classify(bytes: Uint8Array | undefined): 'VALID' | 'UNSUPPORTED' | 'INVALID' {
  if (!bytes) return 'INVALID';
  try {
    parseEnvelope(bytes);
    return 'VALID';
  } catch (e) {
    return e instanceof VaultError && e.code === 'UNSUPPORTED_FORMAT' ? 'UNSUPPORTED' : 'INVALID';
  }
}

function validOrNull(bytes: Uint8Array | undefined): ReturnType<typeof parseEnvelope> | null {
  if (!bytes) return null;
  try {
    return parseEnvelope(bytes);
  } catch {
    return null;
  }
}

export class VaultRepository {
  private constructor(private readonly db: IDBDatabase) {}

  static async open(factory: IDBFactory = indexedDB): Promise<VaultRepository> {
    const db = await openDb(factory);
    const repo = new VaultRepository(db);
    const meta = (await reqP(db.transaction('meta').objectStore('meta').get('schema'))) as { version?: number } | undefined;
    if (meta?.version !== SCHEMA_VERSION) {
      db.close();
      throw new VaultError('UNSUPPORTED_SCHEMA'); // desteklenmeyen schema guvenli durur, veri degismez
    }
    return repo;
  }

  close(): void {
    this.db.close();
  }

  private async get(slot: Slot): Promise<SnapshotRecord | undefined> {
    return (await reqP(this.db.transaction('snapshots').objectStore('snapshots').get(slot))) as SnapshotRecord | undefined;
  }

  async readCurrent(): Promise<{ bytes: Uint8Array; revision: number; opId: string | null } | null> {
    const r = await this.get('current');
    return r ? { bytes: r.bytes, revision: r.revision, opId: r.opId } : null;
  }

  async readPrevious(): Promise<{ bytes: Uint8Array; revision: number } | null> {
    const r = await this.get('previous');
    return r ? { bytes: r.bytes, revision: r.revision } : null;
  }

  /** Ham slotlar: harici yedek/kurtarma yolu icin (silme veya degistirme yapmaz). */
  async rawSlots(): Promise<Partial<Record<Slot, Uint8Array>>> {
    const out: Partial<Record<Slot, Uint8Array>> = {};
    for (const s of ['current', 'previous', 'corrupt', 'corrupt2'] as const) {
      const r = await this.get(s);
      if (r) out[s] = r.bytes;
    }
    return out;
  }

  /** Ham current kaydinin ust verisi (bozuk olsa da CAS icin revizyon). */
  async currentMeta(): Promise<{ revision: number } | null> {
    const r = await this.get('current');
    return r ? { revision: r.revision } : null;
  }

  /**
   * Yikici sifirlama: tum anlik goruntuler ve cihaz durumu tek transaction'da silinir; sema kaydi korunur.
   * Cagiran iki asamali kullanici onayindan sorumludur.
   */
  async wipeAll(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(['snapshots', 'deviceState'], 'readwrite');
      tx.objectStore('snapshots').clear();
      tx.objectStore('deviceState').clear();
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(mapError(tx.error));
    });
  }

  /** Salt-okunur durum degerlendirmesi. Otomatik bos kasa yaratmaz, hicbir sey yazmaz. */
  async inspect(): Promise<{ state: InspectState }> {
    const cur = await this.get('current');
    const prev = await this.get('previous');
    if (!cur && !prev) return { state: 'EMPTY' };
    const k = classify(cur?.bytes);
    if (k === 'VALID') return { state: 'OK' };
    if (k === 'UNSUPPORTED') return { state: 'UNSUPPORTED' }; // onceki goruntuye sessiz donus yok: yeni surum verisi kaybolurdu
    return { state: validOrNull(prev?.bytes) ? 'RECOVERY_AVAILABLE' : 'BOTH_INVALID' };
  }

  /**
   * Compare-and-swap yazim. Tek readwrite transaction; sifreleme transaction disinda bitmis olmali.
   * expectedRevision null => ilk kasa (current yok). Uyusmazlik => CONFLICT (kor son-yazan-kazan yok).
   */
  commit(p: { expectedRevision: number | null; newBytes: Uint8Array; opId: string; allowReplace?: boolean } & CommitExtras): Promise<CommitStatus> {
    if (p.newBytes.length > LIMITS.fileBytes) return Promise.reject(new VaultError('TOO_LARGE'));
    let parsed: ReturnType<typeof parseEnvelope>;
    try {
      parsed = parseEnvelope(p.newBytes);
    } catch (e) {
      return Promise.reject(mapError(e));
    }
    const monotonic = parsed.revision === (p.expectedRevision ?? 0) + 1;
    if (!monotonic && !p.allowReplace) return Promise.reject(new VaultError('INVALID_INPUT'));

    return new Promise<CommitStatus>((resolve, reject) => {
      const tx = this.db.transaction(['snapshots', 'deviceState'], 'readwrite');
      const store = tx.objectStore('snapshots');
      const dev = tx.objectStore('deviceState');
      let outcome: CommitStatus | VaultError = 'COMMITTED';
      const fail = (e: unknown) => {
        outcome = mapError(e);
        try {
          tx.abort();
        } catch {
          /* zaten sonlanmis */
        }
      };
      try {
        const getReq = store.get('current');
        getReq.onsuccess = () => {
          try {
            const cur = getReq.result as SnapshotRecord | undefined;
            if (cur && cur.opId === p.opId && cur.revision === parsed.revision) {
              outcome = 'ALREADY_APPLIED'; // commit olmus, cevap kaybolmus: yinelenen yazim yok
              return;
            }
            if ((cur?.revision ?? null) !== p.expectedRevision) return fail(new VaultError('CONFLICT'));
            if (cur && !p.allowReplace && (cur.vaultId !== parsed.header.vaultId || parsed.header.keyEpoch < cur.keyEpoch)) {
              return fail(new VaultError('CONFLICT'));
            }
            const applyDevice = () => {
              if (!p.deviceState) return;
              if (p.deviceState.kind === 'clear') {
                dev.delete('state');
                return;
              }
              const op = p.deviceState;
              const dr = dev.get('state');
              dr.onsuccess = () => {
                try {
                  const d = dr.result as DeviceRecord | undefined;
                  if ((d?.stateRevision ?? null) !== op.expectedRevision) return fail(new VaultError('CONFLICT'));
                  dev.put({ key: 'state', bytes: op.bytes, stateRevision: op.stateRevision } satisfies DeviceRecord);
                } catch (e) {
                  fail(e);
                }
              };
              dr.onerror = () => fail(dr.error);
            };
            if (p.dropPrevious) store.delete('previous');
            if (cur) {
              if (p.quarantineCurrent) {
                // onceki karantina kopyasi ezilmez: 'corrupt2'ye tasinir
                const gc = store.get('corrupt');
                gc.onsuccess = () => {
                  if (gc.result) store.put({ ...(gc.result as SnapshotRecord), slot: 'corrupt2' } satisfies SnapshotRecord);
                  store.put({ ...cur, slot: 'corrupt' } satisfies SnapshotRecord);
                };
                gc.onerror = () => fail(gc.error);
              }
              else if (!p.dropPrevious) store.put({ ...cur, slot: 'previous' } satisfies SnapshotRecord);
            }
            applyDevice();
            store.put({
              slot: 'current', bytes: p.newBytes, revision: parsed.revision, keyEpoch: parsed.header.keyEpoch,
              vaultId: parsed.header.vaultId, opId: p.opId,
            } satisfies SnapshotRecord);
          } catch (e) {
            fail(e);
          }
        };
        getReq.onerror = () => fail(getReq.error);
      } catch (e) {
        fail(e);
      }
      tx.oncomplete = () => (outcome instanceof VaultError ? reject(outcome) : resolve(outcome)); // 'complete' olmadan basari yok
      tx.onabort = () => reject(outcome instanceof VaultError ? outcome : mapError(tx.error));
      tx.onerror = () => {
        if (!(outcome instanceof VaultError)) outcome = mapError(tx.error);
      };
    });
  }

  /**
   * Acik kullanici kurtarma akisi: yalniz previous, cagiranin verify() ile (tag dogrulamali unlock) onayladigi
   * durumda current olur. Bozuk current silinmez, 'corrupt' slotuna tasinir.
   */
  async recoverFromPrevious(verify: (previousBytes: Uint8Array) => Promise<void>): Promise<void> {
    const prev = await this.get('previous');
    if (!prev || !validOrNull(prev.bytes)) throw new VaultError('NO_VAULT');
    const insp = await this.inspect();
    if (insp.state !== 'RECOVERY_AVAILABLE') throw new VaultError('CONFLICT'); // gereksiz geri alma yok; desteklenmeyen (daha yeni) kasa asla geri alinmaz (A156)
    await verify(prev.bytes); // AUTH_FAILED ise hicbir yazim olmaz
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(['snapshots'], 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get('current');
      g.onsuccess = () => {
        const cur = g.result as SnapshotRecord | undefined;
        const gc = st.get('corrupt');
        gc.onsuccess = () => {
          if (cur) {
            if (gc.result) st.put({ ...(gc.result as SnapshotRecord), slot: 'corrupt2' } satisfies SnapshotRecord); // onceki karantina kopyasi ezilmez
            st.put({ ...cur, slot: 'corrupt' } satisfies SnapshotRecord);
          }
        };
        st.put({ ...prev, slot: 'current', opId: null } satisfies SnapshotRecord);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(mapError(tx.error));
    });
  }

  async readDeviceState(): Promise<{ bytes: Uint8Array; stateRevision: number } | null> {
    const r = (await reqP(this.db.transaction('deviceState').objectStore('deviceState').get('state'))) as DeviceRecord | undefined;
    return r ? { bytes: r.bytes, stateRevision: r.stateRevision } : null;
  }

  async writeDeviceState(expectedRevision: number | null, bytes: Uint8Array, stateRevision: number): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const tx = this.db.transaction(['deviceState'], 'readwrite');
      const st = tx.objectStore('deviceState');
      let err: VaultError | null = null;
      const g = st.get('state');
      g.onsuccess = () => {
        const cur = g.result as DeviceRecord | undefined;
        if ((cur?.stateRevision ?? null) !== expectedRevision) {
          err = new VaultError('CONFLICT');
          tx.abort();
          return;
        }
        st.put({ key: 'state', bytes, stateRevision } satisfies DeviceRecord);
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(err ?? mapError(tx.error));
    });
  }

  /** Test/denetim yardimcisi: tum kalici degerlerin ham bayt dokumu (plaintext sizinti testi). */
  async dumpAllBytes(): Promise<Uint8Array[]> {
    const out: Uint8Array[] = [];
    for (const name of ['snapshots', 'deviceState', 'meta'] as const) {
      const all = (await reqP(this.db.transaction(name).objectStore(name).getAll())) as Array<Record<string, unknown>>;
      for (const rec of all) out.push(new TextEncoder().encode(JSON.stringify(rec, (_k, v) => (v instanceof Uint8Array ? Array.from(v) : v))));
      for (const rec of all) for (const v of Object.values(rec)) if (v instanceof Uint8Array) out.push(v);
    }
    return out;
  }
}

export { equalBytes };
