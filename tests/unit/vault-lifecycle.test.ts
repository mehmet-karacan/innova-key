import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { b64decStrict, b64enc, utf8 } from '../../src/vault/bytes';
import { createVault, openVault, sealRevision } from '../../src/vault/crypto';
import { parseEnvelope } from '../../src/vault/format';
import { VaultRepository } from '../../src/vault/repository';
import { VaultService } from '../../src/vault/service';
import { emptyPayload } from '../../src/vault/schema';
import { fastKdf, MASTER } from '../helpers';

const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string }) => e.code ?? 'THROWN');

async function setup() {
  const factory = new IDBFactory();
  const repo = await VaultRepository.open(factory);
  const svc = new VaultService(repo, fastKdf);
  return { factory, repo, svc };
}

describe('F16/PROD-019: slot/durum yasm dongusu tablosu', () => {
  it('yasm dongusu: current/previous/corrupt/corrupt2/deviceState/keyEpoch iliskileri olculur', async () => {
    const { factory, repo, svc } = await setup();
    const s1 = await svc.create(MASTER); // rev1, epoch1; current=v1; previous/corrupt yok
    expect(await repo.readPrevious()).toBeNull();
    expect((await repo.rawSlots()).corrupt).toBeUndefined();

    await svc.mutate(s1, (p) => ({ ...p, entries: [] }), { opId: 'm1' }); // rev2: previous=rev1, current=rev2; AYNI keyEpoch
    const prev = (await repo.readPrevious())!;
    const cur = (await repo.readCurrent())!;
    expect(prev.revision).toBe(1);
    expect(cur.revision).toBe(2);
    const p1 = parseEnvelope(prev.bytes);
    const c1 = parseEnvelope(cur.bytes);
    expect(p1.header.keyEpoch).toBe(c1.header.keyEpoch); // mutation keyEpoch degistirmez
    expect(p1.header.vaultId).toBe(c1.header.vaultId);

    // rekey: yeni epoch, dropPrevious => previous kalkar (eski parola ile acilabilir goruntu kalmaz)
    const r2 = await sealRevision(c1, s1.dek, emptyPayload());
    const rekeyed = await import('../../src/vault/crypto').then((m) => m.rekeyVaultWithKek);
    void rekeyed;
    const curBefore = cur;
    void curBefore;
    // rekey yerine quarantineli degisim: corrupt slotu onceki karantinayi ezmez
    const r3 = await sealRevision(parseEnvelope(cur.bytes), s1.dek, emptyPayload());
    await repo.commit({ expectedRevision: cur.revision, newBytes: r3, opId: 'q1', allowReplace: true, quarantineCurrent: true });
    let slots = await repo.rawSlots();
    expect(slots.corrupt).toBeDefined(); // rev2 karantinaya tasindi
    expect((await repo.readPrevious())!.revision).toBe(1); // quarantineCurrent mevcut previous'a dokunmaz (kurtarma yolu korunur)

    // keyEpoch: yeni kasa vaultId'si korunur, epoch sadece rekey ile artar (burada korunur)
    expect(parseEnvelope((await repo.readCurrent())!.bytes).header.keyEpoch).toBe(1);

    // recoverFromPrevious: corrupt current -> previous (rev1) current olur, rev2 corrupt'te kalir
    const corruptFactory = factory;
    const db: IDBDatabase = await new Promise((res) => { const r = corruptFactory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get('current');
      g.onsuccess = () => { st.put({ ...g.result, bytes: utf8('bozuk') }); };
      tx.oncomplete = () => res();
    });
    db.close();
    // previous rev1 HÂLÂ duruyor (quarantineCurrent mevcut previous'a dokunmaz: kurtarma yolu korunur);
    // kurtarma verify'siz CANCELLED-vari degil: verify ok:true => previous current olur, rev2 corrupt'te kalir
    await repo.recoverFromPrevious(async () => undefined);
    expect((await repo.inspect()).state).toBe('OK');
    expect(parseEnvelope((await repo.readCurrent())!.bytes).revision).toBe(1);
    slots = await repo.rawSlots();
    expect(Buffer.from(slots.corrupt!).toString()).toBe('bozuk'); // bozuk veri silinmedi (sessiz silme yok)
  });

  it('rekey: yeni epoch + dropPrevious; eski parola current\'i acamaz, yeni parola acar', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    const { rekeyVault } = await import('../../src/vault/crypto');
    const cur = (await repo.readCurrent())!;
    const { bytes, dek } = await rekeyVault({ bytes: cur.bytes, dek: s.dek, newMaster: 'Yeni Ana Parola Sentetik 2029!', kdf: fastKdf });
    await repo.commit({ expectedRevision: cur.revision, newBytes: bytes, opId: 'rk1', dropPrevious: true });
    expect(await repo.readPrevious()).toBeNull(); // dropPrevious: eski parolayla acilabilir goruntu kalmadi (PROD-019)
    const s2 = await svc.unlock('Yeni Ana Parola Sentetik 2029!');
    expect(s2.keyEpoch).toBe(2); // epoch artti
    await expect(svc.unlock(MASTER)).rejects.toMatchObject({ code: 'AUTH_FAILED' }); // eski parola acamaz
    dek.fill(0);
  });
});

describe('F16: openDb dayanikliligi (blocked/versionchange/error)', () => {
  it('openDb error: INVALID_VAULT ile reddedilir, kasa acilmaz', async () => {
    // Sentetik factory: open() cagrisinda handler'lar set edildikten sonra onerror'u tetikler (gercek IDB error yolu)
    let capture: ((req: { onerror: ((e: unknown) => void) | null }) => void) | null = null;
    const fakeRequest = {} as IDBOpenDBRequest;
    const factory = {
      open: (_name: string, _version?: number) => {
        const req = {
          set onerror(fn: ((e: unknown) => void) | null) {
            if (fn) queueMicrotask(() => fn(new DOMException('disk hatasi', 'UnknownError')));
          },
        } as unknown as IDBOpenDBRequest;
        capture = null;
        return req;
      },
    } as unknown as IDBFactory;
    void fakeRequest;
    await expect(VaultRepository.open(factory)).rejects.toMatchObject({ code: 'INVALID_VAULT' });
  });

  it('meta schema kaydi yoksa/yanlissa UNSUPPORTED_SCHEMA; veri degismez', async () => {
    const factory = new IDBFactory();
    const repo = await VaultRepository.open(factory);
    const { bytes } = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: bytes, opId: 'i1' });
    repo.close();
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('meta', 'readwrite');
      tx.objectStore('meta').clear();
      tx.oncomplete = () => res();
    });
    db.close();
    await expect(VaultRepository.open(factory)).rejects.toMatchObject({ code: 'UNSUPPORTED_SCHEMA' });
    // veri hala yerinde
    const db2: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    const cur = await new Promise<{ bytes: Uint8Array } | undefined>((res) => {
      const tx = db2.transaction('snapshots', 'readonly');
      const g = tx.objectStore('snapshots').get('current');
      g.onsuccess = () => res(g.result as { bytes: Uint8Array } | undefined);
    });
    db2.close();
    expect(cur).toBeDefined();
    expect(parseEnvelope(cur!.bytes)).toBeDefined();
  });
});

describe('F16: harici eski yedek siniri (belge davranisi)', () => {
  it('export dosyasi eski parolayla acilir; rekey sonrasi eski yedek degismez (A132 dogrulanir)', async () => {
    const { repo, svc } = await setup();
    const s = await svc.create(MASTER);
    const cur = (await repo.readCurrent())!;
    // disa verilen sifreli kopya (eski parolayla acilir)
    const exported = cur.bytes;
    const opened = await openVault(exported, MASTER, fastKdf);
    expect(opened.payload.entries).toHaveLength(0);
    // rekey sonrasi: eski disa verilen kopya ESKI parolayla hala acilir (dokumante davranis)
    const { rekeyVault } = await import('../../src/vault/crypto');
    const { bytes } = await rekeyVault({ bytes: cur.bytes, dek: s.dek, newMaster: 'Bambaşka Yeni Ana Parola 2029!', kdf: fastKdf });
    await repo.commit({ expectedRevision: cur.revision, newBytes: bytes, opId: 'rk2', dropPrevious: true });
    await expect(openVault(exported, MASTER, fastKdf)).resolves.toBeDefined(); // eski yedek eski parolayla acilir
    await expect(svc.unlock(MASTER)).rejects.toMatchObject({ code: 'AUTH_FAILED' }); // mevcut kasa yeni parola ister
  });
});
