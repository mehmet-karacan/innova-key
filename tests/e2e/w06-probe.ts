// Gercek tarayici uzanti sayfasi baglaminda W06 probe'u (yalniz test paketine eklenir; uretim dist'ine girmez).
import { KdfRunner, type KdfWorkerLike } from '../../src/ui/kdf-runner';
import { send, unlockFlow } from '../../src/ui/unlock';
import { hashWasmKdf } from '../../src/vault/kdf-hashwasm';
import type { Entry, Scope } from '../../src/vault/schema';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';

const runner = new KdfRunner(() => new Worker(new URL('kdf.js', import.meta.url), { type: 'module' }) as unknown as KdfWorkerLike);

function mk(title: string, username: string, password: string, scopes: Scope[]): Entry {
  return {
    id: crypto.randomUUID(), title, username, password, scopes, scopeRevision: 1, autoFillEnabled: true,
    notes: '', tags: [], createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
  };
}

Object.assign(globalThis, {
  __w06: {
    send,
    unlock: (pw: string) => unlockFlow(runner, pw),
    async seed(master: string) {
      const repo = await VaultRepository.open();
      const svc = new VaultService(repo, hashWasmKdf);
      const s = await svc.create(master);
      const e1 = mk('Kurumsal', 'servis-kullanici', 'W06-PAROLA-KURUMSAL-11', [{ type: 'CORPORATE_INNOVA' }]);
      const e2 = mk('Ikili A', 'kullanici-A', 'W06-PAROLA-A-22', [{ type: 'EXACT_ORIGIN', origin: 'https://ikili.innova.com.tr' }]);
      const e3 = mk('Ikili B', 'kullanici-B', 'W06-PAROLA-B-33', [{ type: 'EXACT_ORIGIN', origin: 'https://ikili.innova.com.tr' }]);
      await svc.mutate(s, (p) => ({ ...p, entries: [e1, e2, e3] }), { opId: 'seed-w06' });
      repo.close();
      return { e1: e1.id, e2: e2.id, e3: e3.id };
    },
  },
});
document.body.dataset.ready = '1';
