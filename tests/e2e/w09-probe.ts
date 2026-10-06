// Gercek tarayici uzanti sayfasi baglaminda W09 probe'u (yalniz test paketine eklenir; uretim dist'ine girmez).
import { b64decStrict, b64enc, utf8 } from '../../src/vault/bytes';
import { openWithDek, sealRevision } from '../../src/vault/crypto';
import { hashWasmKdf } from '../../src/vault/kdf-hashwasm';
import { parseEnvelope } from '../../src/vault/format';
import type { Entry, Scope } from '../../src/vault/schema';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';
import { api } from '../../src/ui/api';
import { KdfRunner, type KdfWorkerLike } from '../../src/ui/kdf-runner';
import { send, unlockFlow } from '../../src/ui/unlock';

const runner = new KdfRunner(() => new Worker(new URL('kdf.js', import.meta.url), { type: 'module' }) as unknown as KdfWorkerLike);

const mk = (i: number, noteBytes: number): Entry => ({
  id: crypto.randomUUID(), title: `Kayit ${i} Sentetik Baslik`, username: `kullanici${i}@ornek.test`, password: `Sentetik-Parola-${i}-${(i * 7919) % 100003}`,
  scopes: [{ type: 'EXACT_ORIGIN', origin: `https://site${i}.innova.com.tr` } as Scope], scopeRevision: 1, autoFillEnabled: true,
  notes: noteBytes > 0 ? 'N'.repeat(noteBytes) : '', tags: i % 5 === 0 ? ['is'] : [], createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
});

const pct = (a: number[], p: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]!; };
const stat = (a: number[]) => ({ n: a.length, p50: Math.round(pct(a, 50)), p95: Math.round(pct(a, 95)), max: Math.round(Math.max(...a)), min: Math.round(Math.min(...a)) });
const heap = () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;

Object.assign(globalThis, {
  __w09: {
    send,
    unlock: (pw: string) => unlockFlow(runner, pw),
    /** Gercek Argon2id ile kasa olusturur ve tek commit ile n kayit ekler. */
    async seedMany(master: string, n: number, noteBytes = 0) {
      const repo = await VaultRepository.open();
      const svc = new VaultService(repo, hashWasmKdf);
      const t0 = performance.now();
      const s = await svc.create(master);
      const entries = Array.from({ length: n }, (_, i) => mk(i, noteBytes));
      const t1 = performance.now();
      await svc.mutate(s, (p) => ({ ...p, entries }), { opId: `seed-${n}` });
      const t2 = performance.now();
      const cur = (await repo.readCurrent())!;
      repo.close();
      return { createMs: Math.round(t1 - t0), mutateMs: Math.round(t2 - t1), fileBytes: cur.bytes.length, revision: parseEnvelope(cur.bytes).revision };
    },
    async unlockTimes(master: string, n: number) {
      const ms: number[] = [];
      for (let i = 0; i < n; i++) {
        await send('UI_LOCK');
        const t0 = performance.now();
        const r = await unlockFlow(runner, master);
        ms.push(performance.now() - t0);
        if (!r.ok) throw new Error(`unlock ${r.code}`);
      }
      return { ms: ms.map(Math.round), ...stat(ms) };
    },
    async listTimes(n: number) {
      const ms: number[] = [];
      let count = -1;
      for (let i = 0; i < n; i++) {
        const t0 = performance.now();
        const r = (await send('UI_ENTRY_LIST')) as { ok: boolean; entries?: unknown[] };
        ms.push(performance.now() - t0);
        count = r.entries?.length ?? -1;
      }
      return { count, ...stat(ms), heap: heap() };
    },
    async saveOne(i: number, noteBytes = 0) {
      const e = mk(i, noteBytes);
      const t0 = performance.now();
      const r = await send('UI_ENTRY_SAVE', { opId: crypto.randomUUID(), entry: { title: e.title, username: e.username, autoFillEnabled: true, notes: e.notes, tags: [], scopes: e.scopes, password: { mode: 'set', value: e.password } } });
      return { r, ms: Math.round(performance.now() - t0) };
    },
    async exportTiming(fileMaster: string) {
      const t0 = performance.now();
      const b = await api.exportBegin();
      if (!b.ok) return { ok: false, code: b.code };
      const salt = Uint8Array.from(atob(b.salt), (c) => c.charCodeAt(0));
      const kek = await runner.derive(fileMaster.normalize('NFC'), salt);
      const r = await api.exportComplete(b.exportId, b64enc(kek));
      const ms = Math.round(performance.now() - t0);
      return r.ok ? { ok: true, ms, b64Length: r.bytes.length, entries: r.entries, bytes: r.bytes } : { ok: false, code: r.code };
    },
    async verifyTiming(b64: string, fileMaster: string) {
      const t0 = performance.now();
      const b = await api.importBegin(b64, 'verify');
      if (!b.ok) return { ok: false, code: b.code };
      const salt = Uint8Array.from(atob(b.fileSalt), (c) => c.charCodeAt(0));
      const kek = await runner.derive(fileMaster.normalize('NFC'), salt);
      const r = await api.importComplete({ importId: b.importId, kekFile: b64enc(kek) });
      return r.ok ? { ok: true, ms: Math.round(performance.now() - t0), entries: r.entries } : { ok: false, code: r.code };
    },
    async rekeyTiming(newMaster: string) {
      const t0 = performance.now();
      const b = await api.rekeyBegin();
      if (!b.ok) return { ok: false, code: b.code };
      const salt = Uint8Array.from(atob(b.salt), (c) => c.charCodeAt(0));
      const kek = await runner.derive(newMaster.normalize('NFC'), salt);
      const r = await api.rekeyComplete(b.rekeyId, b64enc(kek));
      return { ok: r.ok, code: r.code, ms: Math.round(performance.now() - t0) };
    },
    async slots() {
      const repo = await VaultRepository.open();
      const raw = await repo.rawSlots();
      const state = (await repo.inspect()).state;
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(raw)) if (v) out[k] = v.length;
      repo.close();
      return { slots: out, state };
    },
    /**
     * SAYFA baglaminda dogrudan depo yazimi (oturumdaki DEK ile): gercek QuotaExceededError testi icin.
     * (Storage.overrideQuotaForOrigin servis worker'ina uygulanmaz; sayfa baglami uygulanir.)
     */
    async directBigCommit(noteBytes: number, count = 1) {
      const rec = (await chrome.storage.session.get('innova.session.v1'))['innova.session.v1'] as { dek: string } | undefined;
      if (!rec) return { ok: false, code: 'NO_SESSION' };
      const repo = await VaultRepository.open();
      try {
        const cur = (await repo.readCurrent())!;
        const dek = b64decStrict(rec.dek);
        const { payload, parsed } = await openWithDek(cur.bytes, dek);
        const extra = Array.from({ length: count }, (_, i) => mk(900000 + i, noteBytes));
        const bytes = await sealRevision(parsed, dek, { ...payload, entries: [...payload.entries, ...extra] });
        await repo.commit({ expectedRevision: cur.revision, newBytes: bytes, opId: crypto.randomUUID() });
        return { ok: true };
      } catch (e) {
        return { ok: false, code: (e as { code?: string }).code ?? String(e).slice(0, 60) };
      } finally {
        repo.close();
      }
    },
    async allBytesContain(needles: string[]) {
      const repo = await VaultRepository.open();
      const all = await repo.dumpAllBytes();
      repo.close();
      const text = all.map((b) => new TextDecoder('latin1').decode(b)).join('\n');
      return needles.filter((n) => text.includes(n));
    },
    /** Daha yeni bicim / sema simulasyonu (A156). */
    async makeFutureFormat() {
      const repo = await VaultRepository.open();
      const cur = (await repo.readCurrent())!;
      repo.close();
      const p = parseEnvelope(cur.bytes);
      const h = JSON.parse(new TextDecoder().decode(p.headerBytes)) as Record<string, unknown>;
      h['formatVersion'] = 2;
      const fut = utf8(JSON.stringify({ protected: b64enc(utf8(JSON.stringify(h))), wrappedKey: b64enc(p.wrappedKey), revision: p.revision, payloadIv: b64enc(p.payloadIv), ciphertext: b64enc(p.ciphertext) }));
      const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open('innova-anahtar'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      await new Promise<void>((res) => {
        const tx = db.transaction('snapshots', 'readwrite');
        const st = tx.objectStore('snapshots');
        const g = st.get('current');
        g.onsuccess = () => { st.put({ ...g.result, bytes: fut }); };
        tx.oncomplete = () => res();
      });
      db.close();
    },
    async setSchemaVersion(v: number) {
      const db: IDBDatabase = await new Promise((res, rej) => { const r = indexedDB.open('innova-anahtar'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
      await new Promise<void>((res) => { const tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put({ key: 'schema', version: v }); tx.oncomplete = () => res(); });
      db.close();
    },
  },
});
document.body.dataset.ready = '1';
