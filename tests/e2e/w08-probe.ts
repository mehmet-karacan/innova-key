// Gercek tarayici uzanti sayfasi baglaminda W08 probe'u (yalniz test paketine eklenir; uretim dist'ine girmez).
import { send } from '../../src/ui/unlock';
import { b64enc, utf8 } from '../../src/vault/bytes';
import { hashWasmKdf } from '../../src/vault/kdf-hashwasm';
import { parseEnvelope } from '../../src/vault/format';
import type { Entry, Scope } from '../../src/vault/schema';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';

function mk(title: string, username: string, password: string, scopes: Scope[], notes = ''): Entry {
  return {
    id: crypto.randomUUID(), title, username, password, scopes, scopeRevision: 1, autoFillEnabled: true,
    notes, tags: [], createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
  };
}

const hex = async (b: Uint8Array) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource)), (x) => x.toString(16).padStart(2, '0')).join('').slice(0, 16);

const rawDb = (): Promise<IDBDatabase> => new Promise((res, rej) => { const r = indexedDB.open('innova-anahtar'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

Object.assign(globalThis, {
  __w08: {
    send,
    async seed(master: string) {
      const repo = await VaultRepository.open();
      const svc = new VaultService(repo, hashWasmKdf);
      const s = await svc.create(master);
      const e1 = mk('Kurumsal', 'servis-kullanici', 'W08-PAROLA-KURUMSAL-11', [{ type: 'CORPORATE_INNOVA' }], 'GIZLI-NOT-W08');
      const e2 = mk('Magaza', 'ali', 'W08-PAROLA-MAGAZA-22', [{ type: 'EXACT_ORIGIN', origin: 'https://gizli-magaza.innova.com.tr' }]);
      await svc.mutate(s, (p) => ({ ...p, entries: [e1, e2] }), { opId: 'seed-w08' });
      repo.close();
      return { e1: e1.id, e2: e2.id };
    },
    /** Slot ozeti: yalniz kisa hash ve boyut (icerik yok). */
    async slots() {
      const repo = await VaultRepository.open();
      const raw = await repo.rawSlots();
      const out: Record<string, { h: string; n: number }> = {};
      for (const [k, v] of Object.entries(raw)) if (v) out[k] = { h: await hex(v), n: v.length };
      const state = (await repo.inspect()).state;
      repo.close();
      return { slots: out, state };
    },
    async header() {
      const repo = await VaultRepository.open();
      const cur = await repo.readCurrent();
      repo.close();
      if (!cur) return null;
      const p = parseEnvelope(cur.bytes);
      return { vaultId: p.header.vaultId, keyEpoch: p.header.keyEpoch, revision: p.revision, salt: b64enc(p.salt), wrapIv: b64enc(p.wrapIv), wrapped: b64enc(p.wrappedKey).slice(0, 12) };
    },
    async deviceStateExists() {
      const repo = await VaultRepository.open();
      const d = await repo.readDeviceState();
      repo.close();
      return d !== null;
    },
    async corrupt(slot: 'current' | 'previous') {
      const db = await rawDb();
      await new Promise<void>((res) => {
        const tx = db.transaction('snapshots', 'readwrite');
        const st = tx.objectStore('snapshots');
        const g = st.get(slot);
        g.onsuccess = () => { if (g.result) st.put({ ...g.result, bytes: utf8('bozuk') }); };
        tx.oncomplete = () => res();
      });
      db.close();
    },
    async allBytesContain(needles: string[]) {
      const repo = await VaultRepository.open();
      const all = await repo.dumpAllBytes();
      repo.close();
      const text = all.map((b) => new TextDecoder('latin1').decode(b)).join('\n');
      return needles.filter((n) => text.includes(n));
    },
  },
});
document.body.dataset.ready = '1';
