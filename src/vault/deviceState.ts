import { b64decStrict, b64enc, concat, equalBytes, type Rng, randomBytes, u32be, utf8, utf8DecodeStrict } from './bytes';
import { LIMITS, SIZES, UINT32_MAX } from './constants';
import { aeadOpen, aeadSeal } from './crypto';
import { VaultError } from './errors';

/** §7.4: export edilmeyen, DEK ile sifreli cihaz durumu. */
export interface TrustRecord {
  origin: string;
  entryId: string;
  scopeRevision: number;
  source: 'USER' | 'POLICY';
}
export interface PreferredAccount {
  origin: string;
  entryId: string;
  scopeRevision: number;
}
export interface DeviceState {
  trusts: TrustRecord[];
  preferred: PreferredAccount[];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const bad = (): never => {
  throw new VaultError('INVALID_VAULT');
};

/** AAD = "INNVLT01:DEVICE\0" || U32(len vaultId) || vaultId || U32(keyEpoch) || U32(stateRevision) */
export function deviceAad(vaultId: string, keyEpoch: number, stateRevision: number): Uint8Array {
  const id = utf8(vaultId);
  return concat(utf8('INNVLT01:DEVICE\0'), u32be(id.length), id, u32be(keyEpoch), u32be(stateRevision));
}

export function validateDeviceState(v: unknown): DeviceState {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return bad();
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (keys.length !== 2 || !Object.hasOwn(o, 'trusts') || !Object.hasOwn(o, 'preferred')) return bad();
  const t = o['trusts'];
  const p = o['preferred'];
  if (!Array.isArray(t) || !Array.isArray(p) || t.length > LIMITS.deviceTrusts || p.length > LIMITS.deviceTrusts) return bad();
  const origin = (x: unknown): string => {
    if (typeof x !== 'string') return bad();
    try {
      const u = new URL(x);
      if (u.protocol !== 'https:' || u.origin !== x) return bad();
    } catch {
      return bad();
    }
    return x;
  };
  const id = (x: unknown): string => (typeof x === 'string' && UUID.test(x) ? x : bad());
  const exact = (r: unknown, ks: string[]): Record<string, unknown> => {
    if (typeof r !== 'object' || r === null || Array.isArray(r)) return bad();
    const rr = r as Record<string, unknown>;
    if (Object.keys(rr).length !== ks.length || !ks.every((k) => Object.hasOwn(rr, k))) return bad();
    return rr;
  };
  return {
    trusts: t.map((r) => {
      const x = exact(r, ['origin', 'entryId', 'scopeRevision', 'source']);
      const rev = x['scopeRevision'];
      if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 1 || rev > UINT32_MAX) return bad();
      if (x['source'] !== 'USER' && x['source'] !== 'POLICY') return bad();
      return { origin: origin(x['origin']), entryId: id(x['entryId']), scopeRevision: rev, source: x['source'] };
    }),
    preferred: p.map((r) => {
      const x = exact(r, ['origin', 'entryId', 'scopeRevision']);
      const rev = x['scopeRevision'];
      if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 1 || rev > UINT32_MAX) return bad();
      return { origin: origin(x['origin']), entryId: id(x['entryId']), scopeRevision: rev };
    }),
  };
}

export interface DeviceCtx {
  vaultId: string;
  keyEpoch: number;
}

/** Sabit alan sirali kapali zarf: {"v":1,"stateRevision":n,"iv":"..","ciphertext":".."} */
export async function sealDeviceState(
  dek: Uint8Array, ctx: DeviceCtx, state: DeviceState, stateRevision: number, rng: Rng = randomBytes,
): Promise<Uint8Array> {
  const clean = validateDeviceState(state);
  const pt = utf8(JSON.stringify({ trusts: clean.trusts, preferred: clean.preferred }));
  if (pt.length > LIMITS.deviceStateBytes) throw new VaultError('TOO_LARGE');
  const iv = rng(SIZES.iv);
  const ct = await aeadSeal(dek, iv, pt, deviceAad(ctx.vaultId, ctx.keyEpoch, stateRevision));
  return utf8(JSON.stringify({ v: 1, stateRevision, iv: b64enc(iv), ciphertext: b64enc(ct) }));
}

export async function openDeviceState(dek: Uint8Array, ctx: DeviceCtx, bytes: Uint8Array): Promise<{ state: DeviceState; stateRevision: number }> {
  if (bytes.length > LIMITS.deviceStateBytes * 2) throw new VaultError('TOO_LARGE');
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(utf8DecodeStrict(bytes)) as Record<string, unknown>;
  } catch {
    return bad();
  }
  if (typeof o !== 'object' || o === null || Object.keys(o).join() !== 'v,stateRevision,iv,ciphertext' || o['v'] !== 1) return bad();
  const rev = o['stateRevision'];
  if (typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev < 0 || rev > UINT32_MAX) return bad();
  const iv = b64decStrict(String(o['iv']));
  const ct = b64decStrict(String(o['ciphertext']));
  if (iv.length !== SIZES.iv) return bad();
  const pt = await aeadOpen(dek, iv, ct, deviceAad(ctx.vaultId, ctx.keyEpoch, rev));
  let j: unknown;
  try {
    j = JSON.parse(utf8DecodeStrict(pt));
  } catch {
    return bad();
  }
  const state = validateDeviceState(j);
  // Yeniden uretim ayni baytlari vermeli (canonical)
  if (!equalBytes(utf8(JSON.stringify({ trusts: state.trusts, preferred: state.preferred })), pt)) return bad();
  return { state, stateRevision: rev };
}

export const emptyDeviceState = (): DeviceState => ({ trusts: [], preferred: [] });
