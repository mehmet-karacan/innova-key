import { b64decStrict, b64enc, concat, equalBytes, u32be, utf8, utf8DecodeStrict } from './bytes';
import { CIPHER, FORMAT_VERSION, KDF_PROFILE, LIMITS, MAGIC, MASTER_ENCODING, SIZES, UINT32_MAX } from './constants';
import { VaultError } from './errors';

export interface Header {
  magic: string;
  formatVersion: number;
  vaultId: string;
  keyEpoch: number;
  masterEncoding: string;
  kdf: {
    name: string; version: number; memoryKiB: number; iterations: number;
    parallelism: number; salt: string; outputBytes: number;
  };
  cipher: { name: string; tagBits: number };
  wrapIv: string;
}

export interface ParsedEnvelope {
  header: Header;
  headerBytes: Uint8Array;
  salt: Uint8Array;
  wrapIv: Uint8Array;
  wrappedKey: Uint8Array;
  revision: number;
  payloadIv: Uint8Array;
  ciphertext: Uint8Array;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const invalid = (): never => {
  throw new VaultError('INVALID_VAULT');
};
const unsupported = (): never => {
  throw new VaultError('UNSUPPORTED_FORMAT');
};

/** §7.3 sabit anahtar sirasi; whitespace yok. */
export function serializeHeader(h: Header): Uint8Array {
  return utf8(
    JSON.stringify({
      magic: h.magic, formatVersion: h.formatVersion, vaultId: h.vaultId, keyEpoch: h.keyEpoch,
      masterEncoding: h.masterEncoding,
      kdf: {
        name: h.kdf.name, version: h.kdf.version, memoryKiB: h.kdf.memoryKiB, iterations: h.kdf.iterations,
        parallelism: h.kdf.parallelism, salt: h.kdf.salt, outputBytes: h.kdf.outputBytes,
      },
      cipher: { name: h.cipher.name, tagBits: h.cipher.tagBits },
      wrapIv: h.wrapIv,
    }),
  );
}

export function buildHeader(p: { vaultId: string; keyEpoch: number; salt: Uint8Array; wrapIv: Uint8Array }): Header {
  return {
    magic: MAGIC, formatVersion: FORMAT_VERSION, vaultId: p.vaultId, keyEpoch: p.keyEpoch,
    masterEncoding: MASTER_ENCODING, kdf: { ...KDF_PROFILE, salt: b64enc(p.salt) },
    cipher: { ...CIPHER }, wrapIv: b64enc(p.wrapIv),
  };
}

export function serializeEnvelope(e: {
  headerBytes: Uint8Array; wrappedKey: Uint8Array; revision: number; payloadIv: Uint8Array; ciphertext: Uint8Array;
}): Uint8Array {
  return utf8(
    JSON.stringify({
      protected: b64enc(e.headerBytes), wrappedKey: b64enc(e.wrappedKey), revision: e.revision,
      payloadIv: b64enc(e.payloadIv), ciphertext: b64enc(e.ciphertext),
    }),
  );
}

type Obj = Record<string, unknown>;
function exact(v: unknown, keys: readonly string[]): Obj {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return invalid();
  const o = v as Obj;
  const own = Object.keys(o);
  if (own.length !== keys.length || !keys.every((k) => Object.hasOwn(o, k))) return invalid();
  return o;
}
const uint32 = (v: unknown): number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 1 && v <= UINT32_MAX && !Object.is(v, -0) ? v : invalid();
const str = (v: unknown): string => (typeof v === 'string' ? v : invalid());

/** Parse; KDF veya sifre cozme cagrilmadan once sabit profil esitligi kontrol edilir (A020/A021). */
export function parseEnvelope(raw: Uint8Array): ParsedEnvelope {
  if (raw.length > LIMITS.fileBytes) throw new VaultError('TOO_LARGE');
  const text = utf8DecodeStrict(raw);
  if (text.charCodeAt(0) === 0xfeff) return invalid();
  let outer: unknown;
  try {
    outer = JSON.parse(text);
  } catch {
    return invalid();
  }
  const o = exact(outer, ['protected', 'wrappedKey', 'revision', 'payloadIv', 'ciphertext']);
  const headerBytes = b64decStrict(str(o['protected']));
  const wrappedKey = b64decStrict(str(o['wrappedKey']));
  const payloadIv = b64decStrict(str(o['payloadIv']));
  const ciphertext = b64decStrict(str(o['ciphertext']));
  const revision = uint32(o['revision']);

  let hj: unknown;
  try {
    const ht = utf8DecodeStrict(headerBytes);
    if (ht.charCodeAt(0) === 0xfeff) return invalid();
    hj = JSON.parse(ht);
  } catch {
    return invalid();
  }
  const h = exact(hj, ['magic', 'formatVersion', 'vaultId', 'keyEpoch', 'masterEncoding', 'kdf', 'cipher', 'wrapIv']);
  const k = exact(h['kdf'], ['name', 'version', 'memoryKiB', 'iterations', 'parallelism', 'salt', 'outputBytes']);
  const c = exact(h['cipher'], ['name', 'tagBits']);

  if (h['magic'] !== MAGIC || h['formatVersion'] !== FORMAT_VERSION || h['masterEncoding'] !== MASTER_ENCODING) return unsupported();
  if (
    k['name'] !== KDF_PROFILE.name || k['version'] !== KDF_PROFILE.version || k['memoryKiB'] !== KDF_PROFILE.memoryKiB ||
    k['iterations'] !== KDF_PROFILE.iterations || k['parallelism'] !== KDF_PROFILE.parallelism ||
    k['outputBytes'] !== KDF_PROFILE.outputBytes || c['name'] !== CIPHER.name || c['tagBits'] !== CIPHER.tagBits
  ) {
    return unsupported();
  }
  const vaultId = str(h['vaultId']);
  if (!UUID.test(vaultId)) return invalid();
  const header: Header = {
    magic: MAGIC, formatVersion: FORMAT_VERSION, vaultId, keyEpoch: uint32(h['keyEpoch']), masterEncoding: MASTER_ENCODING,
    kdf: { ...KDF_PROFILE, salt: str(k['salt']) }, cipher: { ...CIPHER }, wrapIv: str(h['wrapIv']),
  };
  const salt = b64decStrict(header.kdf.salt);
  const wrapIv = b64decStrict(header.wrapIv);
  if (salt.length !== SIZES.salt || wrapIv.length !== SIZES.iv || payloadIv.length !== SIZES.iv) return invalid();
  if (wrappedKey.length !== SIZES.wrappedKey) return invalid();
  if (ciphertext.length < SIZES.tag) return invalid();

  // Canonical kontrol: bilinen alanlardan yeniden uretilen bayt'lar orijinalle esit olmali.
  // (Yinelenen anahtar, sira, bosluk, 1.0/1e0 gibi sayi temsilleri burada yakalanir.)
  if (!equalBytes(serializeHeader(header), headerBytes)) return invalid();
  if (!equalBytes(serializeEnvelope({ headerBytes, wrappedKey, revision, payloadIv, ciphertext }), raw)) return invalid();

  return { header, headerBytes, salt, wrapIv, wrappedKey, revision, payloadIv, ciphertext };
}

const ascii = (s: string) => utf8(s);

export const aadWrap = (headerBytes: Uint8Array): Uint8Array =>
  concat(ascii('INNVLT01:WRAP\0'), u32be(headerBytes.length), headerBytes);

export const aadData = (headerBytes: Uint8Array, wrappedKey: Uint8Array, revision: number): Uint8Array =>
  concat(ascii('INNVLT01:DATA\0'), u32be(headerBytes.length), headerBytes, wrappedKey, u32be(revision));
