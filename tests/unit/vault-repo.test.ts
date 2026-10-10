import { IDBFactory, IDBObjectStore } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { utf8 } from '../../src/vault/bytes';
import { createVault, openWithDek } from '../../src/vault/crypto';
import {
  emptyDeviceState, openDeviceState, sealDeviceState, type DeviceState,
} from '../../src/vault/deviceState';
import { parseEnvelope } from '../../src/vault/format';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';
import { bytesContain, entry, fastKdf, MASTER, payloadWith } from '../helpers';

const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string }) => e.code ?? 'THROWN');
const MARK_TITLE = 'GIZLI-BASLIK-7f3a91';
const MARK_PASS = 'GIZLI-PAROLA-c4d2e8';
const MARK_SITE = 'gizli-site-b81f.ornek.test';

async function setup() {
  const factory = new IDBFactory();
  const repo = await VaultRepository.open(factory);
  const svc = new VaultService(repo, fastKdf);
  return { factory, repo, svc };
}

afterEach(() => vi.restoreAllMocks());

describe('A027/A028 kalici CRUD ve plaintext yok', () => {
  it('ekle/duzenle/sil yeniden acilista dogru; IDB dokumunde plaintext karsiligi yok', async () => {
    const { factory, repo, svc } = await setup();
    const s = await svc.create(MASTER);
    const e1 = entry({ title: MARK_TITLE, password: MARK_PASS, username: 'kullanici-xyz', notes: 'not-qwe',
      tags: ['etiket-abc'], scopes: [{ type: 'EXACT_ORIGIN', origin: `https://${MARK_SITE}` }] });
    await svc.mutate(s, (p) => ({ ...p, entries: [...p.entries, e1] }), { opId: 'op-1' });
    await svc.mutate(s, (p) => ({ ...p, entries: p.entries.map((e) => ({ ...e, title: 'Yeni baslik' })) }), { opId: 'op-2' });

    for (const m of [MARK_TITLE, MARK_PASS, MARK_SITE, 'kullanici-xyz', 'not-qwe', 'etiket-abc', 'Yeni baslik']) {
      for (const dump of await repo.dumpAllBytes()) expect(bytesContain(dump, utf8(m)), m).toBe(false);
    }

    repo.close();
    const repo2 = await VaultRepository.open(factory);
    const svc2 = new VaultService(repo2, fastKdf);
    const s2 = await svc2.unlock(MASTER);
    const { payload, revision } = await svc2.read(s2);
    expect(revision).toBe(3);
    expect(payload.entries).toHaveLength(1);
    expect(payload.entries[0]!.title).toBe('Yeni baslik');
    expect(payload.entries[0]!.password).toBe(MARK_PASS);

    await svc2.mutate(s2, (p) => ({ ...p, entries: [] }), { opId: 'op-3' });
    expect((await svc2.read(s2)).payload.entries).toHaveLength(0);
  });
});

describe('A030 eszamanli duzenleme', () => {
  it('ayni anda 25 mutation sessiz veri kaybi olmadan serilestirilir', async () => {
    const { svc } = await setup();
    const s = await svc.create(MASTER);
    await Promise.all(
      Array.from({ length: 25 }, (_, i) => svc.mutate(s, (p) => ({ ...p, entries: [...p.entries, entry({ title: `k${i}` })] }), { opId: `op-${i}` })),
    );
    const { payload, revision } = await svc.read(s);
    expect(payload.entries).toHaveLength(25);
    expect(new Set(payload.entries.map((e) => e.title)).size).toBe(25);
    expect(revision).toBe(26);
  });

  it('iki ayri servis ayni revision uzerine yazarsa kor ezme yerine CONFLICT', async () => {
    const { factory, repo, svc } = await setup();
    const s = await svc.create(MASTER);
    const cur = (await repo.readCurrent())!;
    const { parsed } = await openWithDek(cur.bytes, s.dek);
    const { sealRevision } = await import('../../src/vault/crypto');
    const a = await sealRevision(parsed, s.dek, payloadWith(entry({ title: 'A' })));
    const b = await sealRevision(parsed, s.dek, payloadWith(entry({ title: 'B' })));
    expect(await repo.commit({ expectedRevision: 1, newBytes: a, opId: 'x1' })).toBe('COMMITTED');
    expect(await code(repo.commit({ expectedRevision: 1, newBytes: b, opId: 'x2' }))).toBe('CONFLICT');
    const svc2 = new VaultService(await VaultRepository.open(factory), fastKdf);
    expect((await svc2.read(await svc2.unlock(MASTER))).payload.entries[0]!.title).toBe('A');
  });

  it('revision atlayan veya baska kasanin dosyasini current yapan yazim reddedilir', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    const other = (await createVault({ master: MASTER, payload: payloadWith(), kdf: fastKdf })).bytes;
    expect(await code(repo.commit({ expectedRevision: 1, newBytes: other, opId: 'o1' }))).toBe('INVALID_INPUT'); // rev 1 != 2
    void s;
  });
});

describe('A029/A031/A033 transaction abort, kapanma ve quota', () => {
  it('commit icinde hata: current VE previous oldugu gibi kalir (atomiklik); UI basari bildirmez', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    await svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'ilk' })] }), { opId: 'a1' });
    await svc.mutate(s, (p) => ({ ...p, entries: [...p.entries, entry({ title: 'ikinci' })] }), { opId: 'a2' });
    const beforeCur = (await repo.readCurrent())!;
    const beforePrev = (await repo.readPrevious())!;

    const real = IDBObjectStore.prototype.put;
    let n = 0;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...a: Parameters<typeof real>) {
      if (++n === 2) throw new DOMException('disk dolu', 'QuotaExceededError'); // previous yazildi, current yazilamadi
      return real.apply(this, a);
    });
    const r = await code(svc.mutate(s, (p) => ({ ...p, entries: [...p.entries, entry({ title: 'ucuncu' })] }), { opId: 'a3' }));
    expect(r).toBe('QUOTA');
    vi.restoreAllMocks();

    const afterCur = (await repo.readCurrent())!;
    const afterPrev = (await repo.readPrevious())!;
    expect(Buffer.from(afterCur.bytes).equals(Buffer.from(beforeCur.bytes))).toBe(true);
    expect(Buffer.from(afterPrev.bytes).equals(Buffer.from(beforePrev.bytes))).toBe(true);
    expect((await svc.read(s)).payload.entries.map((e) => e.title)).toEqual(['ilk', 'ikinci']);
  });

  it('commit oncesi sonlanma: yarim/gecersiz bayt current olamaz', async () => {
    const { repo, svc } = await setup();
    await svc.create(MASTER);
    expect(await code(repo.commit({ expectedRevision: 1, newBytes: utf8('{"protected":"x"'), opId: 'y' }))).toBe('INVALID_VAULT');
    expect((await repo.readCurrent())!.revision).toBe(1);
  });
});

describe('A032 commit sonrasi belirsizlik', () => {
  it('ayni opId ile retry duplicate kayit uretmez', async () => {
    const { svc } = await setup();
    const s = await svc.create(MASTER);
    const add = (p: ReturnType<typeof payloadWith>) => ({ ...p, entries: [...p.entries, entry({ title: 'tek' })] });
    expect(await svc.mutate(s, add, { opId: 'ayni-op' })).toBe('COMMITTED');
    // cevap kayboldu varsayimi: UI ayni islemi tekrar gonderir
    expect(await svc.mutate(s, add, { opId: 'ayni-op' })).toBe('ALREADY_APPLIED');
    const { payload, revision } = await svc.read(s);
    expect(payload.entries).toHaveLength(1);
    expect(revision).toBe(2);
  });
});

describe('A034/A035/A036 bozulma ve kurtarma', () => {
  async function twoRevisions() {
    const ctx = await setup();
    const s = await ctx.svc.create(MASTER);
    await ctx.svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'v2' })] }), { opId: 'r2' });
    await ctx.svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'v3' })] }), { opId: 'r3' });
    return { ...ctx, s };
  }
  const corruptCurrent = async (factory: IDBFactory) => {
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get('current');
      g.onsuccess = () => { st.put({ ...g.result, bytes: utf8('bozuk') }); };
      tx.oncomplete = () => res();
    });
    db.close();
  };

  it('current bozuksa sessiz rollback yok; yalniz dogrulanarak acik kurtarma akisi', async () => {
    const { factory, repo, svc } = await twoRevisions();
    await corruptCurrent(factory);
    expect((await repo.inspect()).state).toBe('RECOVERY_AVAILABLE');
    expect(await code(svc.unlock(MASTER))).toBe('INVALID_VAULT'); // otomatik previous acilmaz
    expect((await repo.readPrevious())!.revision).toBe(2);

    // yanlis parola ile kurtarma: yazim yok
    const { openVault: wrongOpen } = await import('../../src/vault/crypto');
    expect(await code(repo.recoverFromPrevious(async (b) => { await wrongOpen(b, 'yanlis kurtarma parolasi', fastKdf); }))).toBe('AUTH_FAILED');
    expect((await repo.inspect()).state).toBe('RECOVERY_AVAILABLE');

    const { openVault } = await import('../../src/vault/crypto');
    await repo.recoverFromPrevious(async (b) => { await openVault(b, MASTER, fastKdf); });
    expect((await repo.inspect()).state).toBe('OK');
    const s2 = await svc.unlock(MASTER);
    expect((await svc.read(s2)).payload.entries[0]!.title).toBe('v2');
    expect((await repo.rawSlots()).corrupt).toBeDefined(); // bozuk veri silinmedi
  });

  it('iki snapshot da bozuksa otomatik bos kasa/silme yok; ham baytlar harici yedek icin erisilebilir', async () => {
    const { factory, repo, svc } = await twoRevisions();
    await corruptCurrent(factory);
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get('previous');
      g.onsuccess = () => { st.put({ ...g.result, bytes: utf8('bozuk2') }); };
      tx.oncomplete = () => res();
    });
    db.close();
    expect((await repo.inspect()).state).toBe('BOTH_INVALID');
    expect(await code(svc.create(MASTER))).toBe('CONFLICT'); // bos kasa yaratilmaz
    expect(await code(repo.recoverFromPrevious(async () => undefined))).toBe('NO_VAULT');
    const raw = await repo.rawSlots();
    expect(Buffer.from(raw.current!).toString()).toBe('bozuk');
    expect(Buffer.from(raw.previous!).toString()).toBe('bozuk2');
  });

  it('tekrarlanan yanlis ana parola hicbir seyi degistirmez ve reset tetiklemez', async () => {
    const { repo, svc } = await twoRevisions();
    const before = await repo.rawSlots();
    for (let i = 0; i < 12; i++) expect(await code(svc.unlock(`yanlis parola numara ${i}`))).toBe('AUTH_FAILED');
    const after = await repo.rawSlots();
    expect(Buffer.from(after.current!).equals(Buffer.from(before.current!))).toBe(true);
    expect(Buffer.from(after.previous!).equals(Buffer.from(before.previous!))).toBe(true);
    expect((await repo.inspect()).state).toBe('OK');
    expect(await code(svc.unlock(MASTER))).toBe('OK');
  });

  // F03 (PROD-012): kurtarma plani verify beklerken current/previous degisiyorsa CAS CONFLICT + sifir yazim
  it('verify beklerken baska gecerli yazim current degistirirse CONFLICT; yeni current eski revizyona donmez', async () => {
    const { factory, repo, svc } = await twoRevisions(); // current v3 (rev3), previous v2 (rev2)
    await corruptCurrent(factory); // current bozuk, previous saglam
    expect((await repo.inspect()).state).toBe('RECOVERY_AVAILABLE');

    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const running = repo.recoverFromPrevious(async () => { await gate; }); // verify sinirinda asili
    await new Promise((r) => setTimeout(r, 10));
    // Yaristaki islem (import/rekey/CRUD): ayni vault uzerinden gecerli yeni current (rev4)
    const { openVault, sealRevision } = await import('../../src/vault/crypto');
    const prev = (await repo.readPrevious())!;
    const u2 = await openVault(prev.bytes, MASTER, fastKdf);
    try {
      const r3 = await sealRevision(u2.parsed, u2.dek, u2.payload);
      const r4 = await sealRevision(parseEnvelope(r3), u2.dek, u2.payload);
      expect(await repo.commit({ expectedRevision: 3, newBytes: r4, opId: 'race-writer' })).toBe('COMMITTED');
    } finally {
      u2.dek.fill(0);
    }
    release();
    expect(await code(running)).toBe('CONFLICT'); // F03: eski kaynakta burada eski previous current'a yaziliyordu
    // Sifir recovery yazimi: current yaristaki yeni gecerli kasa (rev4); bozuk veri corrupt slotuna recovery tarafindan tasinmadi
    const cur = (await repo.readCurrent())!;
    expect(cur.revision).toBe(4);
    expect((await repo.inspect()).state).toBe('OK');
    const raw = await repo.rawSlots();
    expect(raw.corrupt).toBeUndefined();
    // kasa yeni masterla (aynisi) acilir, rev4 icerigi korunur
    const s = await svc.unlock(MASTER);
    expect((await svc.read(s)).revision).toBe(4);
  });

  it('verify beklerken rakip recovery tamamlanmissa CONFLICT; current ikinci recoverynin sonucu kalir', async () => {
    const { factory, repo } = await twoRevisions();
    await corruptCurrent(factory);
    expect((await repo.inspect()).state).toBe('RECOVERY_AVAILABLE');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const first = repo.recoverFromPrevious(async () => { await gate; }); // verify sinirinda asili
    await new Promise((r) => setTimeout(r, 10));
    const { openVault } = await import('../../src/vault/crypto');
    await repo.recoverFromPrevious(async (b) => { await openVault(b, MASTER, fastKdf); }); // rakip kurtarma basarili
    release();
    expect(await code(first)).toBe('CONFLICT');
    const cur = (await repo.readCurrent())!;
    expect(cur.revision).toBe(2); // ikinci recoverynin sonucu (v2)
    expect((await repo.inspect()).state).toBe('OK');
    const raw = await repo.rawSlots();
    // F03: ilk planin gec yazimi saglam v2'yi 'corrupt' slotuna tasiyip orijinal bozuk veriyi kaybetmesin
    expect(Buffer.from(raw.corrupt!).toString()).toBe('bozuk');
  });
});



describe('A037 DB schema', () => {
  it('desteklenmeyen (daha yeni) schema guvenli durur; veri degismez', async () => {
    const { factory, repo, svc } = await setup();
    const s = await svc.create(MASTER);
    await svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'korunmali' })] }), { opId: 'k1' });
    const before = (await repo.readCurrent())!.bytes;
    repo.close();
    await new Promise<void>((res) => { const r = factory.open('innova-anahtar', 2); r.onsuccess = () => { r.result.close(); res(); }; });
    expect(await code(VaultRepository.open(factory))).toBe('UNSUPPORTED_SCHEMA');
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar', 2); r.onsuccess = () => res(r.result); });
    const rec = await new Promise<{ bytes: Uint8Array }>((res) => { const g = db.transaction('snapshots').objectStore('snapshots').get('current'); g.onsuccess = () => res(g.result); });
    expect(Buffer.from(rec.bytes).equals(Buffer.from(before))).toBe(true);
    db.close();
  });
});

describe('A038 silme siniri', () => {
  it('silinen kayit guncel listeden kalkar; previous eski kaydi tasir (belgelenen sinir)', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    await svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'silinecek' })] }), { opId: 'd1' });
    await svc.mutate(s, (p) => ({ ...p, entries: [] }), { opId: 'd2' });
    expect((await svc.read(s)).payload.entries).toHaveLength(0);
    const prev = await repo.readPrevious();
    const { payload } = await openWithDek(prev!.bytes, s.dek);
    expect(payload.entries.map((e) => e.title)).toEqual(['silinecek']);
  });
});

describe('A039 cihaz durumu', () => {
  const ctx = { vaultId: '00000000-0000-4000-8000-000000000001', keyEpoch: 1 };
  const dek = new Uint8Array(32).fill(7);
  const state: DeviceState = {
    trusts: [{ origin: 'https://ornek.test', entryId: crypto.randomUUID(), scopeRevision: 1, source: 'USER' }],
    preferred: [],
  };

  it('round-trip; baska vault/keyEpoch/stateRevision baglami reddedilir', async () => {
    const b = await sealDeviceState(dek, ctx, state, 1);
    expect((await openDeviceState(dek, ctx, b)).state).toEqual(state);
    expect(await code(openDeviceState(dek, { ...ctx, keyEpoch: 2 }, b))).toBe('AUTH_FAILED');
    expect(await code(openDeviceState(dek, { ...ctx, vaultId: '00000000-0000-4000-8000-000000000002' }, b))).toBe('AUTH_FAILED');
    const tampered = utf8(Buffer.from(b).toString().replace('"stateRevision":1', '"stateRevision":2'));
    expect(await code(openDeviceState(dek, ctx, tampered))).toBe('AUTH_FAILED');
    expect(await code(openDeviceState(new Uint8Array(32).fill(8), ctx, b))).toBe('AUTH_FAILED');
  });

  it('plaintext origin/entryId sifreli bayt icinde bulunmaz', async () => {
    const b = await sealDeviceState(dek, ctx, state, 1);
    expect(bytesContain(b, utf8('ornek.test'))).toBe(false);
    expect(bytesContain(b, utf8(state.trusts[0]!.entryId))).toBe(false);
  });

  it('bozuk cihaz durumu kasa parolalarini etkilemez; yeniden sifirlanabilir', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    await svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'saglam' })] }), { opId: 'dv1' });
    await repo.writeDeviceState(null, utf8('bozuk-cihaz-durumu'), 1);
    const dev = (await repo.readDeviceState())!;
    const ctx2 = { vaultId: s.vaultId, keyEpoch: s.keyEpoch };
    expect(await code(openDeviceState(s.dek, ctx2, dev.bytes))).toBe('INVALID_VAULT'); // cagiran: otomatik doldurmayi kapatir
    expect((await svc.read(s)).payload.entries[0]!.title).toBe('saglam');
    const fresh = await sealDeviceState(s.dek, ctx2, emptyDeviceState(), 2);
    await repo.writeDeviceState(1, fresh, 2); // acik kullanici sifirlamasi
    expect((await openDeviceState(s.dek, ctx2, (await repo.readDeviceState())!.bytes)).state).toEqual(emptyDeviceState());
    expect(await code(repo.writeDeviceState(1, fresh, 3))).toBe('CONFLICT');
  });
});

describe('A040 kilit / yazma yarisi', () => {
  it('prepare, encrypt ve commit arasinda kilit: commit yok, plaintext donmez', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    // Acik oturum: yazim basarili
    expect(await code(svc.mutate(s, (p) => ({ ...p, entries: [entry()] }), { opId: 'l1', guard: () => true }))).toBe('OK');
    const rev = (await repo.readCurrent())!.revision;
    // Kilitli oturum: mutate ve read reddedilir, kasa degismez
    const locked = () => false;
    expect(await code(svc.mutate(s, (p) => p, { opId: 'l3', guard: locked }))).toBe('LOCKED');
    expect(await code(svc.read(s, locked))).toBe('LOCKED');
    expect((await repo.readCurrent())!.revision).toBe(rev);
  });

  it('encrypt sonrasi kilit gelirse (2. kontrol) yazim iptal olur', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    let n = 0;
    const guard = () => ++n === 1; // ilk kontrol gecer, encrypt sonrasi kontrol basarisiz
    expect(await code(svc.mutate(s, (p) => ({ ...p, entries: [entry({ title: 'yazilmamali' })] }), { opId: 'z1', guard }))).toBe('LOCKED');
    expect((await repo.readCurrent())!.revision).toBe(1);
    expect(parseEnvelope((await repo.readCurrent())!.bytes).revision).toBe(1);
  });
});
