import { createHash } from 'node:crypto';
import type { Kdf } from '../src/vault/crypto';
import type { Rng } from '../src/vault/bytes';
import type { Entry, Payload } from '../src/vault/schema';

/** YALNIZ TEST: hizli sahte KDF (uretimde yok). Gercek Argon2id testleri ayrica hash-wasm ile kosar. */
export const fastKdf: Kdf = {
  async derive(master, salt) {
    return new Uint8Array(createHash('sha256').update('FAST:').update(master, 'utf8').update(salt).digest());
  },
};

export function seqRng(...chunks: Uint8Array[]): Rng {
  const q = [...chunks];
  return (n) => {
    const c = q.shift();
    if (!c || c.length !== n) throw new Error(`seqRng beklenmeyen istek ${n}`);
    return c;
  };
}

export const range = (start: number, n: number): Uint8Array => Uint8Array.from({ length: n }, (_, i) => start + i);

export const MASTER = 'Sentetik Test Ana Parolasi 2026!';

export function entry(over: Partial<Entry> = {}): Entry {
  return {
    id: crypto.randomUUID(),
    title: 'Ornek',
    username: 'kullanici',
    password: 'SENTETIK-parola',
    scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://ornek.test' }],
    scopeRevision: 1,
    autoFillEnabled: true,
    notes: '',
    tags: [],
    createdAt: '2026-10-05T10:00:00.000Z',
    updatedAt: '2026-10-05T10:00:00.000Z',
    ...over,
  };
}

export const payloadWith = (...entries: Entry[]): Payload => ({
  schemaVersion: 1,
  entries,
  preferences: { autoFillEnabled: true },
});

export function bytesContain(hay: Uint8Array, needle: Uint8Array): boolean {
  return Buffer.from(hay).includes(Buffer.from(needle));
}
