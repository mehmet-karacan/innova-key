import { newRequestId } from '../shared/protocol';

/** Worker arayuzu (gercekte dedicated Worker; testte sahte). */
export interface KdfWorkerLike {
  onmessage: ((e: { data: unknown }) => void) | null;
  onerror: ((e: unknown) => void) | null;
  postMessage(msg: unknown): void;
  terminate(): void;
}

export class KdfCancelled extends Error {
  constructor() {
    super('KDF_CANCELLED');
    this.name = 'KdfCancelled';
  }
}

/**
 * Tek deneme = tek worker. cancel() worker'i sonlandirir (kilit/iptal/yeni deneme); sonuc yalniz attemptId ile
 * eslesirse kabul edilir. Sonlandirilmis worker'dan gec gelen sonuc hicbir etki yapmaz.
 */
export class KdfRunner {
  private worker: KdfWorkerLike | null = null;
  private current: { attemptId: string; reject: (e: Error) => void } | null = null;

  constructor(private readonly createWorker: () => KdfWorkerLike) {}

  get active(): boolean {
    return this.current !== null;
  }

  derive(password: string, salt: Uint8Array): Promise<Uint8Array> {
    this.cancel(); // onceki deneme iptal
    const attemptId = newRequestId();
    const w = this.createWorker();
    this.worker = w;
    return new Promise<Uint8Array>((resolve, reject) => {
      this.current = { attemptId, reject };
      w.onmessage = (e) => {
        const d = e.data as { type?: string; attemptId?: string; key?: Uint8Array; code?: string } | null;
        if (!d || d.attemptId !== attemptId || this.current?.attemptId !== attemptId) return; // eski/yabanci sonuc
        this.finish();
        if (d.type === 'done' && d.key instanceof Uint8Array && d.key.length === 32) resolve(d.key);
        else reject(new Error(String(d.code ?? 'KDF_FAILED')));
      };
      w.onerror = () => {
        if (this.current?.attemptId !== attemptId) return;
        this.finish();
        reject(new Error('KDF_FAILED'));
      };
      w.postMessage({ type: 'derive', attemptId, password, salt });
    });
  }

  private finish(): void {
    this.worker?.terminate();
    this.worker = null;
    this.current = null;
  }

  cancel(): void {
    const cur = this.current;
    this.finish();
    cur?.reject(new KdfCancelled());
  }
}
