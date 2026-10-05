import { argon2id } from 'hash-wasm';

interface DeriveRequest {
  type: 'derive';
  attemptId: string;
  password: string;
  salt: Uint8Array;
  memoryKiB: number;
  iterations: number;
  parallelism: number;
  outputBytes: number;
}

const MAX = { memoryKiB: 262144, iterations: 10, parallelism: 8, outputBytes: 64 };
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);

self.onmessage = async (e: MessageEvent<DeriveRequest>) => {
  const d = e.data;
  if (d?.type !== 'derive' || typeof d.attemptId !== 'string') return;
  if (
    d.memoryKiB > MAX.memoryKiB || d.iterations > MAX.iterations ||
    d.parallelism > MAX.parallelism || d.outputBytes > MAX.outputBytes
  ) {
    post({ type: 'error', attemptId: d.attemptId, code: 'KDF_LIMIT' });
    return;
  }
  try {
    const key = await argon2id({
      password: d.password.normalize('NFC'), salt: d.salt, memorySize: d.memoryKiB,
      iterations: d.iterations, parallelism: d.parallelism, hashLength: d.outputBytes, outputType: 'binary',
    });
    post({ type: 'done', attemptId: d.attemptId, key }, [key.buffer]);
  } catch {
    post({ type: 'error', attemptId: d.attemptId, code: 'KDF_FAILED' });
  }
};
