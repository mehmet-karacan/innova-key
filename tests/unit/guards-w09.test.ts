import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { utf8 } from '../../src/vault/bytes';
import { createVault, rekeyVaultWithKek, sealRevision } from '../../src/vault/crypto';
import { parseEnvelope, serializeEnvelope } from '../../src/vault/format';
import { VaultRepository } from '../../src/vault/repository';
import { emptyPayload } from '../../src/vault/schema';
import { fastKdf, MASTER } from '../helpers';

const code = (fn: () => unknown): string => {
  try {
    fn();
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? 'ERR';
  }
};

describe('baslik (protected) canonical denetimi: dis zarf canonical olsa bile', () => {
  it('bosluk, anahtar sirasi, yinelenen anahtar ve 1.0 gibi sayi bicimleri reddedilir', async () => {
    const { bytes } = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    const p = parseEnvelope(bytes);
    const headerText = new TextDecoder().decode(p.headerBytes);
    const header = JSON.parse(headerText) as Record<string, unknown>;
    // yeniden sarma: dis zarf bu kez headerBytes ile tutarli (yalniz BASLIK canonical degil)
    const wrap = (hb: string) => serializeEnvelope({ headerBytes: utf8(hb), wrappedKey: p.wrappedKey, revision: p.revision, payloadIv: p.payloadIv, ciphertext: p.ciphertext });
    const cases: Array<[string, string]> = [
      ['bosluklu', JSON.stringify(header, null, 1)],
      ['sirasi degismis', JSON.stringify({ formatVersion: header['formatVersion'], magic: header['magic'], ...Object.fromEntries(Object.entries(header).slice(2)) })],
      ['yinelenen anahtar', headerText.replace('"keyEpoch":1', '"keyEpoch":1,"keyEpoch":1')],
      ['keyEpoch 1.0', headerText.replace('"keyEpoch":1', '"keyEpoch":1.0')],
      ['keyEpoch 1e0', headerText.replace('"keyEpoch":1', '"keyEpoch":1e0')],
      ['unicode kacisi', headerText.replace('"argon2id"', '"argon\\u0032id"')],
    ];
    for (const [name, hb] of cases) expect(code(() => parseEnvelope(wrap(hb))), name).toMatch(/INVALID_VAULT|UNSUPPORTED_FORMAT/);
    expect(code(() => parseEnvelope(wrap(headerText)))).toBe('OK'); // kontrol: degismemis baslik gecerli
  });
});

describe('CAS: farkli kasa veya dusuk keyEpoch ile uzerine yazma', () => {
  it('baska vaultId ardisik revizyon CONFLICT; dusuk keyEpoch ardisik revizyon CONFLICT; yasal ardisik revizyon kabul', async () => {
    const repo = await VaultRepository.open(new IDBFactory());
    const a = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: a.bytes, opId: 'a1' });

    // baska kasa (farkli vaultId), revizyon 2
    const other = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    const otherR2 = await sealRevision(parseEnvelope(other.bytes), other.dek, emptyPayload());
    await expect(repo.commit({ expectedRevision: 1, newBytes: otherR2, opId: 'x' })).rejects.toMatchObject({ code: 'CONFLICT' });

    // rekey (keyEpoch 2, revizyon 2) kabul
    const salt = new Uint8Array(16).fill(9);
    const kek = await fastKdf.derive('Yeni Sentetik Ana Parola 2029!!', salt);
    const rk = await rekeyVaultWithKek({ bytes: a.bytes, dek: a.dek, kek, salt });
    await repo.commit({ expectedRevision: 1, newBytes: rk.bytes, opId: 'rk' });

    // eski (keyEpoch 1) basliktan uretilmis revizyon 3: vaultId ayni ama keyEpoch dusuk
    const old2 = await sealRevision(parseEnvelope(a.bytes), a.dek, emptyPayload());
    const old3 = await sealRevision(parseEnvelope(old2), a.dek, emptyPayload());
    expect(parseEnvelope(old3).revision).toBe(3);
    expect(parseEnvelope(old3).header.keyEpoch).toBe(1);
    await expect(repo.commit({ expectedRevision: 2, newBytes: old3, opId: 'y' })).rejects.toMatchObject({ code: 'CONFLICT' });

    // yasal ardisik revizyon (keyEpoch 2) kabul
    const ok3 = await sealRevision(parseEnvelope(rk.bytes), rk.dek, emptyPayload());
    expect(await repo.commit({ expectedRevision: 2, newBytes: ok3, opId: 'z' })).toBe('COMMITTED');
  });
});

describe('A156: daha yeni biçim/sema sessizce geri alinmaz ve hicbir sey yazilmaz', () => {
  const rawPut = async (factory: IDBFactory, slot: string, patch: (r: Record<string, unknown>) => Record<string, unknown>) => {
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get(slot);
      g.onsuccess = () => { st.put(patch(g.result)); };
      tx.oncomplete = () => res();
    });
    db.close();
  };
  const futureBytes = async (bytes: Uint8Array): Promise<Uint8Array> => {
    const p = parseEnvelope(bytes);
    const h = JSON.parse(new TextDecoder().decode(p.headerBytes)) as Record<string, unknown>;
    h['formatVersion'] = 2;
    return serializeEnvelope({ headerBytes: utf8(JSON.stringify(h)), wrappedKey: p.wrappedKey, revision: p.revision, payloadIv: p.payloadIv, ciphertext: p.ciphertext });
  };

  it('current daha yeni biçimde: durum UNSUPPORTED (RECOVERY degil), onceki goruntuye donus reddedilir, slotlar degismez', async () => {
    const factory = new IDBFactory();
    const repo = await VaultRepository.open(factory);
    const a = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: a.bytes, opId: 'a1' });
    const r2 = await sealRevision(parseEnvelope(a.bytes), a.dek, emptyPayload());
    await repo.commit({ expectedRevision: 1, newBytes: r2, opId: 'a2' });
    const fut = await futureBytes(r2);
    await rawPut(factory, 'current', (r) => ({ ...r, bytes: fut }));
    expect((await repo.inspect()).state).toBe('UNSUPPORTED');
    const before = await repo.rawSlots();
    await expect(repo.recoverFromPrevious(async () => undefined)).rejects.toMatchObject({ code: 'CONFLICT' });
    const after = await repo.rawSlots();
    expect(Buffer.from(after.current!).equals(Buffer.from(before.current!))).toBe(true);
    expect(Buffer.from(after.previous!).equals(Buffer.from(before.previous!))).toBe(true);
    expect(after.corrupt).toBeUndefined();
  });

  it('desteklenmeyen sema surumu (DB meta) guvenli durur: UNSUPPORTED_SCHEMA, veri degismez', async () => {
    const factory = new IDBFactory();
    const repo = await VaultRepository.open(factory);
    const a = await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: a.bytes, opId: 'a1' });
    repo.close();
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => { const tx = db.transaction('meta', 'readwrite'); tx.objectStore('meta').put({ key: 'schema', version: 99 }); tx.oncomplete = () => res(); });
    db.close();
    await expect(VaultRepository.open(factory)).rejects.toMatchObject({ code: 'UNSUPPORTED_SCHEMA' });
  });
});

describe('karantina (corrupt) slotu onceki kopyayi ezmez', () => {
  it('iki ardisik karantinada ilk kopya corrupt2 olarak korunur, ikincisi corrupt olur; ucuncude en eski dusurulur', async () => {
    const repo = await VaultRepository.open(new IDBFactory());
    const mkVault = async () => (await createVault({ master: MASTER, payload: emptyPayload(), kdf: fastKdf })).bytes;
    const v1 = await mkVault();
    const v2 = await mkVault();
    const v3 = await mkVault();
    const v4 = await mkVault();
    await repo.commit({ expectedRevision: null, newBytes: v1, opId: 'a' });
    await repo.commit({ expectedRevision: 1, newBytes: v2, opId: 'b', allowReplace: true, quarantineCurrent: true });
    let s = await repo.rawSlots();
    expect(Buffer.from(s.corrupt!).equals(Buffer.from(v1))).toBe(true);
    expect(s.corrupt2).toBeUndefined();
    await repo.commit({ expectedRevision: 1, newBytes: v3, opId: 'c', allowReplace: true, quarantineCurrent: true });
    s = await repo.rawSlots();
    expect(Buffer.from(s.corrupt!).equals(Buffer.from(v2))).toBe(true);
    expect(Buffer.from(s.corrupt2!).equals(Buffer.from(v1))).toBe(true); // ilk kopya yok olmadi
    await repo.commit({ expectedRevision: 1, newBytes: v4, opId: 'd', allowReplace: true, quarantineCurrent: true });
    s = await repo.rawSlots();
    expect(Buffer.from(s.corrupt!).equals(Buffer.from(v3))).toBe(true);
    expect(Buffer.from(s.corrupt2!).equals(Buffer.from(v2))).toBe(true);
  });
});
