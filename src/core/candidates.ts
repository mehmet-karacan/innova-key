import type { Plan } from '../domain/capture-rules';
import { b64decStrict, b64enc, concat, type Rng, randomBytes, u32be, utf8, utf8DecodeStrict } from '../vault/bytes';
import { aeadOpen, aeadSeal } from '../vault/crypto';

/**
 * §7.4: kaydetme adaylari. En fazla 120 sn, 5 aday ve toplam 128 KiB. storage.session'da DEK ile sifreli
 * (ayri `INNVLT01:CANDIDATE\0` AAD baglami; aday kimligine ve kaynak belgeye bagli). Plaintext yalniz kimlik/zaman/sekme bilgisidir:
 * kullanici adi, parola, origin ve oneri hedefleri sifreli yukte. Kilit, TTL, onay/iptal ve yeniden baslatmada silinir.
 */

export const CANDIDATE_TTL_MS = 120_000;
export const MAX_CANDIDATES = 5;
export const MAX_CANDIDATE_BYTES = 128 * 1024;

export interface CandidateMeta {
  id: string;
  tabId: number;
  frameId: number;
  documentId: string;
  expires: number;
  /** DEK ile HMAC: ayni sekme+origin+kullanici adi icin tekrarlari tek adaya indirger (plaintext kullanici adi yok). */
  tag: string;
}

interface Stored extends CandidateMeta {
  iv: string;
  ct: string;
}

export interface CandidateData {
  kind: 'LOGIN' | 'NEW';
  origin: string;
  /** F06/PROD-022: yakalanan gercek path (EXACT_PATH kapsami confirm'te korunur; root fallback yok). */
  path: string;
  username: string;
  password: string;
  plan: Plan;
  capturedAt: number;
}

export interface CandidateStorage {
  read(): Promise<unknown>;
  write(list: Stored[]): Promise<void>;
  clear(): Promise<void>;
}

const lp = (b: Uint8Array) => concat(u32be(b.length), b);
export function candidateAad(id: string, tabId: number, frameId: number, documentId: string): Uint8Array {
  return concat(utf8('INNVLT01:CANDIDATE\0'), lp(utf8(id)), lp(utf8(`${tabId}:${frameId}:${documentId}`)));
}

async function hmacTag(dek: Uint8Array, parts: string[]): Promise<string> {
  const key = await crypto.subtle.importKey('raw', dek as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, utf8(`cand-tag\0${parts.join('\0')}`) as BufferSource));
  return Array.from(sig.subarray(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

function validStored(x: unknown): x is Stored {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return typeof o['id'] === 'string' && typeof o['tabId'] === 'number' && typeof o['frameId'] === 'number' && typeof o['documentId'] === 'string' &&
    typeof o['expires'] === 'number' && typeof o['tag'] === 'string' && typeof o['iv'] === 'string' && typeof o['ct'] === 'string';
}

export class CandidateStore {
  constructor(
    private readonly storage: CandidateStorage,
    private readonly now: () => number = Date.now,
    private readonly rng: Rng = randomBytes,
  ) {}

  private chain: Promise<unknown> = Promise.resolve();
  private serial<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(fn, fn);
    this.chain = run.catch(() => undefined);
    return run;
  }

  private async load(): Promise<Stored[]> {
    const raw = await this.storage.read();
    if (!Array.isArray(raw)) return [];
    const now = this.now();
    return raw.filter(validStored).filter((s) => s.expires > now);
  }

  /** Aday ekler. Ayni etiketli (ayni sekme+origin+kullanici adi) eski aday degistirilir; sinirlar asilirsa en eski silinir. */
  add(dek: Uint8Array, at: { tabId: number; frameId: number; documentId: string }, data: CandidateData): Promise<{ ok: true; id: string } | { ok: false; code: 'TOO_LARGE' }> {
    return this.serial(async () => {
      const id = Array.from(this.rng(16), (b) => b.toString(16).padStart(2, '0')).join('');
      const iv = this.rng(12);
      const ct = await aeadSeal(dek, iv, utf8(JSON.stringify(data)), candidateAad(id, at.tabId, at.frameId, at.documentId));
      const tag = await hmacTag(dek, [String(at.tabId), data.origin, data.username, data.kind]);
      const rec: Stored = { id, ...at, expires: this.now() + CANDIDATE_TTL_MS, tag, iv: b64enc(iv), ct: b64enc(ct) };
      if (JSON.stringify([rec]).length > MAX_CANDIDATE_BYTES) return { ok: false as const, code: 'TOO_LARGE' as const };
      let list = (await this.load()).filter((s) => s.tag !== tag); // tekrar: eskisi silinir
      list.push(rec);
      while (list.length > MAX_CANDIDATES || JSON.stringify(list).length > MAX_CANDIDATE_BYTES) list.shift(); // en eski once
      await this.storage.write(list);
      return { ok: true as const, id };
    });
  }

  /** Yalniz plaintext meta (kullanici adi/parola/origin icermez). */
  list(): Promise<CandidateMeta[]> {
    return this.serial(async () => {
      const live = await this.load();
      // sure dolanlari kalicidan da sil
      const raw = await this.storage.read();
      if (Array.isArray(raw) && raw.length !== live.length) await this.storage.write(live);
      return live.map(({ iv: _iv, ct: _ct, ...m }) => m);
    });
  }

  /** Cozer; kimlik/belge baglami (AAD) veya DEK uyusmazsa null. Silmez. */
  open(dek: Uint8Array, id: string): Promise<{ meta: CandidateMeta; data: CandidateData } | null> {
    return this.serial(async () => {
      const s = (await this.load()).find((x) => x.id === id);
      if (!s) return null;
      try {
        const pt = await aeadOpen(dek, b64decStrict(s.iv), b64decStrict(s.ct), candidateAad(s.id, s.tabId, s.frameId, s.documentId));
        const { iv: _iv, ct: _ct, ...meta } = s;
        return { meta, data: JSON.parse(utf8DecodeStrict(pt)) as CandidateData };
      } catch {
        return null;
      }
    });
  }

  remove(id: string): Promise<void> {
    return this.serial(async () => {
      const live = await this.load();
      await this.storage.write(live.filter((s) => s.id !== id));
    });
  }

  removeForTab(tabId: number): Promise<void> {
    return this.serial(async () => {
      const live = await this.load();
      await this.storage.write(live.filter((s) => s.tabId !== tabId));
    });
  }

  /** Kilit / politika / izin degisimi / yeniden baslatma: hepsini sil. */
  clear(): Promise<void> {
    return this.serial(() => this.storage.clear());
  }
}
