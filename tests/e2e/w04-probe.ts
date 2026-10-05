// Gercek tarayici uzanti sayfasi baglaminda W04 probe'u (yalniz test paketine eklenir).
import { KdfRunner, type KdfWorkerLike } from '../../src/ui/kdf-runner';
import { send, unlockFlow } from '../../src/ui/unlock';
import { hashWasmKdf } from '../../src/vault/kdf-hashwasm';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';
import type { Entry, Scope } from '../../src/vault/schema';

const runner = new KdfRunner(() => new Worker(new URL('kdf.js', import.meta.url), { type: 'module' }) as unknown as KdfWorkerLike);

function mk(title: string, scopes: Scope[], password: string): Entry {
  return {
    id: crypto.randomUUID(), title, username: `${title}-kullanici`, password, scopes, scopeRevision: 1, autoFillEnabled: true,
    notes: '', tags: [], createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
  };
}

Object.assign(globalThis, {
  __w04: {
    send,
    unlock: (pw: string) => unlockFlow(runner, pw),
    async seed(master: string) {
      const repo = await VaultRepository.open();
      const svc = new VaultService(repo, hashWasmKdf);
      const s = await svc.create(master);
      const corp = mk('ortak-kurumsal', [{ type: 'CORPORATE_INNOVA' }], 'W04-PAROLA-KURUMSAL-9f1c');
      const ext = mk('dis-site', [{ type: 'EXACT_ORIGIN', origin: 'https://dis-ornek.example.com' }], 'W04-PAROLA-DIS-77aa');
      await svc.mutate(s, (p) => ({ ...p, entries: [corp, ext] }), { opId: 'seed-w04' });
      repo.close();
      return { corp: corp.id, ext: ext.id };
    },
    async leak(needles: string[]) {
      const repo = await VaultRepository.open();
      const dumps = await repo.dumpAllBytes();
      repo.close();
      return needles.map((n) => dumps.some((d) => new TextDecoder('latin1').decode(d).includes(n)));
    },
  },
});
document.body.dataset.ready = '1';
