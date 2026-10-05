import { KDF_PROFILE, SIZES } from '../vault/constants';
import { hashWasmKdf } from '../vault/kdf-hashwasm';

interface DeriveRequest {
  type: 'derive';
  attemptId: string;
  password: string;
  salt: Uint8Array;
}

const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

// Parametre kabul etmez: bellek/iterasyon/paralellik yalnizca sabit profildir (A021/A024).
self.onmessage = async (e: MessageEvent<DeriveRequest>) => {
  const d = e.data;
  if (d?.type !== 'derive' || typeof d.attemptId !== 'string') return;
  if (typeof d.password !== 'string' || !(d.salt instanceof Uint8Array) || d.salt.length !== SIZES.salt) {
    post({ type: 'error', attemptId: d.attemptId, code: 'KDF_LIMIT' });
    return;
  }
  try {
    const key = await hashWasmKdf.derive(d.password.normalize('NFC'), d.salt);
    if (key.length !== KDF_PROFILE.outputBytes) throw new Error('len');
    post({ type: 'done', attemptId: d.attemptId, key }, [key.buffer]);
  } catch {
    post({ type: 'error', attemptId: d.attemptId, code: 'KDF_FAILED' });
  }
};
