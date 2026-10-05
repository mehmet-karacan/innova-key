// Gercek tarayicida (uzanti sayfasi baglami) calisan W03 probe'u. Yalniz test paketine eklenir; uretim dist'ine girmez.
import { KdfRunner, type KdfWorkerLike } from '../../src/ui/kdf-runner';
import { onCoreLocked, send, unlockFlow } from '../../src/ui/unlock';
import { b64decStrict, b64enc } from '../../src/vault/bytes';
import { hashWasmKdf } from '../../src/vault/kdf-hashwasm';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';

let terminated = 0;
const runner = new KdfRunner(() => {
  const w = new Worker(new URL('kdf.js', import.meta.url), { type: 'module' });
  const orig = w.terminate.bind(w);
  w.terminate = () => {
    terminated++;
    orig();
  };
  return w as unknown as KdfWorkerLike;
});
const locks: string[] = [];
onCoreLocked((r) => locks.push(r));

async function begin() {
  const b = await send('UI_UNLOCK_BEGIN', { mode: 'unlock' });
  return { attemptId: String(b['attemptId']), salt: b64decStrict(String(b['salt'])) };
}

Object.assign(globalThis, {
  __w03: {
    send,
    locks: () => locks,
    terminated: () => terminated,
    async createVault(master: string) {
      const repo = await VaultRepository.open();
      await new VaultService(repo, hashWasmKdf).create(master);
      const state = (await repo.inspect()).state;
      repo.close();
      return state;
    },
    async vaultState() {
      const repo = await VaultRepository.open();
      const s = (await repo.inspect()).state;
      repo.close();
      return s;
    },
    unlock: (pw: string) => unlockFlow(runner, pw),
    reauth: (pw: string) => unlockFlow(runner, pw, 'reauth'),
    // A050: KDF surerken kilit; eski (dogru) sonuc kasayi acamamali
    async lateKdf(master: string) {
      const b = await begin();
      const kek = await runner.derive(master, b.salt);
      await send('UI_LOCK');
      const done = await send('UI_UNLOCK_COMPLETE', { attemptId: b.attemptId, kek: b64enc(kek) });
      const st = await send('UI_STATUS');
      return { done, state: st['state'] };
    },
    // A026/A050: iptal worker'i sonlandirir
    async cancelKdf(master: string) {
      const b = await begin();
      const before = terminated;
      const p = runner.derive(master, b.salt).then(() => 'DONE', (e: Error) => e.name);
      runner.cancel();
      return { result: await p, terminatedDelta: terminated - before, active: runner.active };
    },
    // A051: iki UI/deneme cakismasi (ayni sayfadan iki begin)
    async overlap(master: string) {
      const a = await begin();
      const b = await begin();
      const kekA = b64enc(await hashWasmKdf.derive(master.normalize('NFC'), a.salt));
      const kekB = b64enc(await hashWasmKdf.derive(master.normalize('NFC'), b.salt));
      const ra = await send('UI_UNLOCK_COMPLETE', { attemptId: a.attemptId, kek: kekA });
      const rb = await send('UI_UNLOCK_COMPLETE', { attemptId: b.attemptId, kek: kekB });
      return { first: ra['code'] ?? 'OK', second: rb['ok'] === true ? 'OK' : rb['code'] };
    },
  },
});
document.body.dataset.ready = '1';
