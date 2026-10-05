// W01 gercek tarayici probe'u: yalniz test paketine eklenir (uretim dist'inde test kancasi yoktur).
import { newRequestId, PROTOCOL_VERSION } from '../../src/shared/protocol';

const worker = new Worker(new URL('kdf.js', import.meta.url), { type: 'module' });
const send = (type: string) => chrome.runtime.sendMessage({ protocolVersion: PROTOCOL_VERSION, requestId: newRequestId(), type });

function derive(password: string, salt: Uint8Array) {
  const attemptId = newRequestId();
  return new Promise<Uint8Array>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      if (e.data.attemptId !== attemptId) return;
      if (e.data.type === 'done') resolve(e.data.key as Uint8Array);
      else reject(new Error(String(e.data.code)));
    };
    worker.postMessage({ type: 'derive', attemptId, password, salt });
  });
}

Object.assign(globalThis, { __w01: { ping: () => send('UI_PING'), sessionProbe: () => send('UI_SESSION_PROBE'), derive } });
document.body.dataset.ready = '1';
