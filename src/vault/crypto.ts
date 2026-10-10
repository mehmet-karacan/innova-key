import { type Rng, randomBytes, utf8, utf8Length } from './bytes';
import { KDF_PROFILE, LIMITS, SIZES, UINT32_MAX } from './constants';
import { VaultError } from './errors';
import { aadData, aadWrap, buildHeader, parseEnvelope, serializeEnvelope, serializeHeader, type ParsedEnvelope } from './format';
import { decodePayload, encodePayload, type Payload } from './schema';

/** KDF soyutlamasi: yalniz sabit profil (§7.2); parametre kabul etmez. Hata = KDF_FAILED, fallback yok. */
export interface Kdf {
  derive(masterNfc: string, salt: Uint8Array): Promise<Uint8Array>;
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/** utf8-nfc-v1: yalniz NFC; trim/casefold/locale yok. */
export function normalizeMaster(master: string, mode: 'create' | 'unlock'): string {
  if (typeof master !== 'string' || LONE_SURROGATE.test(master)) throw new VaultError('INVALID_INPUT');
  const n = master.normalize('NFC');
  if (utf8Length(n) > LIMITS.masterMaxBytes) throw new VaultError('INVALID_INPUT');
  if (mode === 'create' && [...n].length < LIMITS.masterMinCodePoints) throw new VaultError('INVALID_INPUT');
  if (n.length === 0) throw new VaultError('INVALID_INPUT');
  return n;
}

async function deriveKek(kdf: Kdf, masterNfc: string, salt: Uint8Array): Promise<Uint8Array> {
  let kek: Uint8Array;
  try {
    kek = await kdf.derive(masterNfc, salt);
  } catch {
    throw new VaultError('KDF_FAILED');
  }
  if (!(kek instanceof Uint8Array) || kek.length !== KDF_PROFILE.outputBytes) throw new VaultError('KDF_FAILED');
  return kek;
}

const key = (raw: Uint8Array, usage: 'encrypt' | 'decrypt') =>
  crypto.subtle.importKey('raw', raw as BufferSource, 'AES-GCM', false, [usage]);

async function seal(rawKey: Uint8Array, iv: Uint8Array, pt: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
  const k = await key(rawKey, 'encrypt');
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad as BufferSource, tagLength: 128 }, k, pt as BufferSource,
  );
  return new Uint8Array(ct);
}

async function open(rawKey: Uint8Array, iv: Uint8Array, ct: Uint8Array, aad: Uint8Array): Promise<Uint8Array> {
  try {
    const k = await key(rawKey, 'decrypt');
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad as BufferSource, tagLength: 128 }, k, ct as BufferSource,
    );
    return new Uint8Array(pt);
  } catch {
    throw new VaultError('AUTH_FAILED');
  }
}

export interface Unlocked {
  dek: Uint8Array;
  payload: Payload;
  parsed: ParsedEnvelope;
}

export async function createVault(p: {
  master: string; payload: unknown; kdf: Kdf; rng?: Rng; vaultId?: string;
}): Promise<{ bytes: Uint8Array; dek: Uint8Array }> {
  const rng = p.rng ?? randomBytes;
  const master = normalizeMaster(p.master, 'create');
  encodePayload(p.payload); // KDF'den once dogrula
  const salt = rng(SIZES.salt);
  const kek = await deriveKek(p.kdf, master, salt);
  // Sira (referans vektor uyumu): salt, dek, wrapIv, payloadIv
  return createVaultWithKek({ kek, salt, payload: p.payload, rng, ...(p.vaultId ? { vaultId: p.vaultId } : {}) });
}

/**
 * Core tarafi: ana parola core'a gelmez. UI worker'i yeni salt ile KEK uretir; core DEK'i uretir ve sarar.
 * salt, KEK'i turetmek icin kullanilan salt ile ayni olmali (cagiran sorumlu; header'a yazilir).
 */
export async function createVaultWithKek(p: {
  kek: Uint8Array; salt: Uint8Array; payload: unknown; rng?: Rng; vaultId?: string;
}): Promise<{ bytes: Uint8Array; dek: Uint8Array }> {
  const rng = p.rng ?? randomBytes;
  if (p.kek.length !== KDF_PROFILE.outputBytes || p.salt.length !== SIZES.salt) throw new VaultError('INVALID_INPUT');
  const payloadBytes = encodePayload(p.payload);
  const dek = rng(SIZES.dek);
  const wrapIv = rng(SIZES.iv);
  const payloadIv = rng(SIZES.iv);
  const header = buildHeader({ vaultId: p.vaultId ?? crypto.randomUUID(), keyEpoch: 1, salt: p.salt, wrapIv });
  const headerBytes = serializeHeader(header);
  const wrappedKey = await seal(p.kek, wrapIv, dek, aadWrap(headerBytes));
  const revision = 1;
  const ciphertext = await seal(dek, payloadIv, payloadBytes, aadData(headerBytes, wrappedKey, revision));
  return { bytes: serializeEnvelope({ headerBytes, wrappedKey, revision, payloadIv, ciphertext }), dek };
}

/** Ana parola ile ac. Salt-okunur: hicbir yere yazmaz. */
export async function openVault(bytes: Uint8Array, master: string, kdf: Kdf): Promise<Unlocked> {
  const parsed = parseEnvelope(bytes); // KDF'den once sabit profil eslesmesi
  const masterNfc = normalizeMaster(master, 'unlock');
  const kek = await deriveKek(kdf, masterNfc, parsed.salt);
  return openParsedWithKek(parsed, kek);
}

/** Core tarafi: ana parola core'a gelmez; UI worker'inda turetilen KEK ile acilir. */
export async function openVaultWithKek(bytes: Uint8Array, kek: Uint8Array): Promise<Unlocked> {
  if (kek.length !== KDF_PROFILE.outputBytes) throw new VaultError('AUTH_FAILED');
  return openParsedWithKek(parseEnvelope(bytes), kek);
}

async function openParsedWithKek(parsed: ParsedEnvelope, kek: Uint8Array): Promise<Unlocked> {
  const dek = await open(kek, parsed.wrapIv, parsed.wrappedKey, aadWrap(parsed.headerBytes));
  if (dek.length !== SIZES.dek) throw new VaultError('AUTH_FAILED');
  // F04: unwrap basarili => ana parola DOGRU; payload tag/semasi bozuksa bu AUTH_FAILED (yanlis parola izlenimi)
  // degil VAULT_CORRUPT (veri bozuk) olmali. Teshis: yanlis parola vs bozuk veri ayrimi (PROD-014).
  try {
    return { dek, payload: await decryptPayload(parsed, dek), parsed };
  } catch (e) {
    if (e instanceof VaultError && e.code === 'AUTH_FAILED') throw new VaultError('VAULT_CORRUPT');
    throw e;
  }
}

export async function decryptPayload(parsed: ParsedEnvelope, dek: Uint8Array): Promise<Payload> {
  const pt = await open(dek, parsed.payloadIv, parsed.ciphertext, aadData(parsed.headerBytes, parsed.wrappedKey, parsed.revision));
  return decodePayload(pt);
}

/** Oturumdaki DEK ile ac (KDF yok). */
export async function openWithDek(bytes: Uint8Array, dek: Uint8Array): Promise<{ payload: Payload; parsed: ParsedEnvelope }> {
  const parsed = parseEnvelope(bytes);
  return { payload: await decryptPayload(parsed, dek), parsed };
}

/** Yeni revision: ayni header/DEK, taze payloadIv. */
export async function sealRevision(parsed: ParsedEnvelope, dek: Uint8Array, payload: unknown, rng: Rng = randomBytes): Promise<Uint8Array> {
  if (parsed.revision >= UINT32_MAX) throw new VaultError('LIMIT');
  const revision = parsed.revision + 1;
  const payloadIv = rng(SIZES.iv);
  const ciphertext = await seal(dek, payloadIv, encodePayload(payload), aadData(parsed.headerBytes, parsed.wrappedKey, revision));
  return serializeEnvelope({ headerBytes: parsed.headerBytes, wrappedKey: parsed.wrappedKey, revision, payloadIv, ciphertext });
}

/** Rekey (D11): yeni salt, yeni DEK, yeni wrapIv, keyEpoch+1 ve payload'in tam yeniden sifrelenmesi. */
export async function rekeyVault(p: {
  bytes: Uint8Array; dek: Uint8Array; newMaster: string; kdf: Kdf; rng?: Rng;
}): Promise<{ bytes: Uint8Array; dek: Uint8Array }> {
  const rng = p.rng ?? randomBytes;
  const newMaster = normalizeMaster(p.newMaster, 'create');
  const { payload, parsed } = await openWithDek(p.bytes, p.dek);
  if (parsed.revision >= UINT32_MAX || parsed.header.keyEpoch >= UINT32_MAX) throw new VaultError('LIMIT');
  const payloadBytes = encodePayload(payload);
  const salt = rng(SIZES.salt);
  const dek = rng(SIZES.dek);
  const wrapIv = rng(SIZES.iv);
  const payloadIv = rng(SIZES.iv);
  const header = buildHeader({ vaultId: parsed.header.vaultId, keyEpoch: parsed.header.keyEpoch + 1, salt, wrapIv });
  const headerBytes = serializeHeader(header);
  const kek = await deriveKek(p.kdf, newMaster, salt);
  const wrappedKey = await seal(kek, wrapIv, dek, aadWrap(headerBytes));
  const revision = parsed.revision + 1;
  const ciphertext = await seal(dek, payloadIv, payloadBytes, aadData(headerBytes, wrappedKey, revision));
  return { bytes: serializeEnvelope({ headerBytes, wrappedKey, revision, payloadIv, ciphertext }), dek };
}

/**
 * Core tarafi rekey: yeni ana parola core'a gelmez; UI worker'i yeni salt ile KEK uretir. Yeni salt + yeni DEK + yeni IV'ler,
 * keyEpoch+1, payload'in tam yeniden sifrelenmesi (yalniz wrappedKey degistirilip eski DEK birakilmaz).
 */
export async function rekeyVaultWithKek(p: {
  bytes: Uint8Array; dek: Uint8Array; kek: Uint8Array; salt: Uint8Array; rng?: Rng;
}): Promise<{ bytes: Uint8Array; dek: Uint8Array; keyEpoch: number; vaultId: string }> {
  const rng = p.rng ?? randomBytes;
  if (p.kek.length !== KDF_PROFILE.outputBytes || p.salt.length !== SIZES.salt) throw new VaultError('INVALID_INPUT');
  const { payload, parsed } = await openWithDek(p.bytes, p.dek);
  if (parsed.revision >= UINT32_MAX || parsed.header.keyEpoch >= UINT32_MAX) throw new VaultError('LIMIT');
  if (equalBytesLocal(p.salt, parsed.salt)) throw new VaultError('INVALID_INPUT'); // salt yeniden kullanilamaz
  const payloadBytes = encodePayload(payload);
  const dek = rng(SIZES.dek);
  const wrapIv = rng(SIZES.iv);
  const payloadIv = rng(SIZES.iv);
  const keyEpoch = parsed.header.keyEpoch + 1;
  const header = buildHeader({ vaultId: parsed.header.vaultId, keyEpoch, salt: p.salt, wrapIv });
  const headerBytes = serializeHeader(header);
  const wrappedKey = await seal(p.kek, wrapIv, dek, aadWrap(headerBytes));
  const revision = parsed.revision + 1;
  const ciphertext = await seal(dek, payloadIv, payloadBytes, aadData(headerBytes, wrappedKey, revision));
  return { bytes: serializeEnvelope({ headerBytes, wrappedKey, revision, payloadIv, ciphertext }), dek, keyEpoch, vaultId: parsed.header.vaultId };
}

const equalBytesLocal = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);

/** Sabit baglamli genel AEAD (device state / aday icin). */
export const aeadSeal = seal;
export const aeadOpen = open;
export { utf8 };
