import { newRequestId, PROTOCOL_VERSION } from '../shared/protocol';

// W01 spike: dedicated KDF worker tam sekmeli sayfada yaratilir; sonuc yalniz attemptId ile eslenir.
const worker = new Worker(new URL('kdf.js', import.meta.url), { type: 'module' });

function send(type: 'UI_PING' | 'UI_SESSION_PROBE') {
  return chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type });
}

function derive(password: string, salt: Uint8Array, memoryKiB = 65536) {
  const attemptId = newRequestId();
  return new Promise<Uint8Array>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      if (e.data.attemptId !== attemptId) return;
      if (e.data.type === 'done') resolve(e.data.key as Uint8Array);
      else reject(new Error(String(e.data.code)));
    };
    worker.postMessage({ type: 'derive', attemptId, password, salt, memoryKiB, iterations: 3, parallelism: 4, outputBytes: 32 });
  });
}

// Yalnizca gelistirme/test: uretim paketinde bu kanca build duzeyinde cikarilacak (W09).
Object.assign(globalThis, { __w01: { ping: () => send('UI_PING'), sessionProbe: () => send('UI_SESSION_PROBE'), derive } });
