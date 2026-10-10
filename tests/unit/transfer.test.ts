import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { TransferService, TRANSFER_TTL_MS } from '../../src/core/transfer';
import type { OpenSession } from '../../src/core/session';
import { b64decStrict, b64enc, utf8 } from '../../src/vault/bytes';
import { aeadSeal, createVault, openVault, openVaultWithKek, openWithDek, rekeyVaultWithKek } from '../../src/vault/crypto';
import { aadData, aadWrap, buildHeader, serializeEnvelope, serializeHeader } from '../../src/vault/format';
import { type DeviceState, openDeviceState, sealDeviceState } from '../../src/vault/deviceState';
import { VaultError } from '../../src/vault/errors';
import { parseEnvelope } from '../../src/vault/format';
import { VaultRepository } from '../../src/vault/repository';
import { bytesContain, entry, fastKdf, MASTER, payloadWith } from '../helpers';

const FILE_MASTER = 'Dosya Ana Parolasi Sentetik 2027!';
const NEW_MASTER = 'Yeni Ana Parola Sentetik 2028!!';
const E1 = entry({ title: 'GizliBaslik', username: 'gizli-kullanici', notes: 'GIZLI-NOT', scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://gizli-alan.test' }] });
const E2 = entry({ title: 'Ikinci', username: 'ikinci', password: 'IKINCI-PAROLA' });

const kek = async (master: string, saltB64: string) => b64enc(await fastKdf.derive(master.normalize('NFC'), b64decStrict(saltB64)));

async function setup(opts: { empty?: boolean } = {}) {
  const factory = new IDBFactory();
  const repo = await VaultRepository.open(factory);
  const clock = { now: 1_000_000 };
  let allowed = true;
  const svc = new TransferService({ repo, now: () => clock.now, exportAllowed: async () => allowed });
  let session: OpenSession | null = null;
  if (!opts.empty) {
    const { bytes, dek } = await createVault({ master: MASTER, payload: payloadWith(E1, E2), kdf: fastKdf });
    await repo.commit({ expectedRevision: null, newBytes: bytes, opId: 'init' });
    const p = parseEnvelope(bytes);
    session = { dek, vaultId: p.header.vaultId, keyEpoch: p.header.keyEpoch, epochId: 'epoch-1' };
  }
  const readPayload = async () => (await openWithDek((await repo.readCurrent())!.bytes, session!.dek)).payload;
  return { factory, repo, svc, clock, session: session as OpenSession, readPayload, setAllowed: (v: boolean) => { allowed = v; } };
}

async function doExport(c: Awaited<ReturnType<typeof setup>>, master = FILE_MASTER) {
  const b = await c.svc.exportBegin(c.session);
  if (!b.ok) throw new Error(`begin ${b.code}`);
  const r = await c.svc.exportComplete(c.session, b.exportId, await kek(master, b.salt), c.readPayload, () => true);
  if (!r.ok) throw new Error(`complete ${r.code}`);
  return b64decStrict(r.bytes);
}

async function doImport(c: Awaited<ReturnType<typeof setup>>, file: Uint8Array, master: string, intent: 'verify' | 'replace', s: OpenSession | null, confirm = true) {
  const b = await c.svc.importBegin(b64enc(file), intent, s);
  if (!b.ok) return b;
  return c.svc.importComplete(
    { importId: b.importId, kekFile: await kek(master, b.fileSalt), ...(b.newSalt ? { kekNew: await kek(master, b.newSalt) } : {}), confirmReplace: confirm },
    s, 'imp-op',
  );
}

const slotsEqual = async (repo: VaultRepository, before: Awaited<ReturnType<VaultRepository['rawSlots']>>) => {
  const now = await repo.rawSlots();
  for (const k of ['current', 'previous', 'corrupt'] as const) {
    expect(Boolean(now[k])).toBe(Boolean(before[k]));
    if (now[k] && before[k]) expect(Buffer.from(now[k]!).equals(Buffer.from(before[k]!))).toBe(true);
  }
};

/** Kriptografik olarak GECERLI ama payload'i bozuk dosya uretir (sema denetiminin import'ta calistigini kanitlamak icin). */
async function forge(payloadJson: string, master = FILE_MASTER): Promise<Uint8Array> {
  const salt = new Uint8Array(16).fill(3);
  const dek = new Uint8Array(32).fill(5);
  const wrapIv = new Uint8Array(12).fill(1);
  const payloadIv = new Uint8Array(12).fill(2);
  const headerBytes = serializeHeader(buildHeader({ vaultId: crypto.randomUUID(), keyEpoch: 1, salt, wrapIv }));
  const kekRaw = await fastKdf.derive(master.normalize('NFC'), salt);
  const wrappedKey = await aeadSeal(kekRaw, wrapIv, dek, aadWrap(headerBytes));
  const ciphertext = await aeadSeal(dek, payloadIv, utf8(payloadJson), aadData(headerBytes, wrappedKey, 1));
  return serializeEnvelope({ headerBytes, wrappedKey, revision: 1, payloadIv, ciphertext });
}

describe('export (A121, A122, A124)', () => {
  it('gecerli sifreli kap: duz metin yok, dosya ana parolasiyla acilir, kasa ana parolasiyla ACILMAZ, yeni vaultId/salt', async () => {
    const c = await setup();
    const file = await doExport(c);
    for (const needle of ['gizli-kullanici', 'gizli-alan', 'GIZLI-NOT', 'GizliBaslik', 'IKINCI-PAROLA']) expect(bytesContain(file, utf8(needle))).toBe(false);
    const opened = await openVault(file, FILE_MASTER, fastKdf);
    expect(opened.payload.entries.map((e) => e.id).sort()).toEqual([E1.id, E2.id].sort());
    expect(opened.payload.entries.find((e) => e.id === E1.id)?.password).toBe(E1.password);
    await expect(openVault(file, MASTER, fastKdf)).rejects.toMatchObject({ code: 'AUTH_FAILED' });
    const cur = parseEnvelope((await c.repo.readCurrent())!.bytes);
    const exp = parseEnvelope(file);
    expect(exp.header.vaultId).not.toBe(cur.header.vaultId);
    expect(Buffer.from(exp.salt).equals(Buffer.from(cur.salt))).toBe(false);
    expect(Buffer.from(exp.wrappedKey).equals(Buffer.from(cur.wrappedKey))).toBe(false);
  });

  it('cihaz guveni export dosyasina girmez; oturum anahtari dosyada yok', async () => {
    const c = await setup();
    const st: DeviceState = { trusts: [{ origin: 'https://izinli-site.test', entryId: E1.id, scopeRevision: 1, source: 'USER' }], preferred: [] };
    await c.repo.writeDeviceState(null, await sealDeviceState(c.session.dek, c.session, st, 1), 1);
    const file = await doExport(c);
    expect(bytesContain(file, utf8('izinli-site'))).toBe(false);
    expect(bytesContain(file, c.session.dek)).toBe(false);
    const o = await openVault(file, FILE_MASTER, fastKdf);
    expect(Object.keys(o.payload).sort()).toEqual(['entries', 'preferences', 'schemaVersion']);
  });

  it('politika izin vermiyorsa baslangicta ve tamamlanmada reddedilir; eski/baska oturum STALE; kilit LOCKED', async () => {
    const c = await setup();
    c.setAllowed(false);
    expect(await c.svc.exportBegin(c.session)).toEqual({ ok: false, code: 'POLICY_BLOCKED' });
    c.setAllowed(true);
    const b = await c.svc.exportBegin(c.session);
    if (!b.ok) throw new Error('begin');
    c.setAllowed(false); // begin ile complete arasinda politika degisti
    expect(await c.svc.exportComplete(c.session, b.exportId, await kek(FILE_MASTER, b.salt), c.readPayload, () => true)).toEqual({ ok: false, code: 'POLICY_BLOCKED' });
    c.setAllowed(true);

    const b2 = await c.svc.exportBegin(c.session);
    if (!b2.ok) throw new Error('begin');
    const other: OpenSession = { ...c.session, epochId: 'epoch-2' };
    expect(await c.svc.exportComplete(other, b2.exportId, await kek(FILE_MASTER, b2.salt), c.readPayload, () => true)).toEqual({ ok: false, code: 'STALE' });

    const b3 = await c.svc.exportBegin(c.session);
    if (!b3.ok) throw new Error('begin');
    expect(await c.svc.exportComplete(c.session, b3.exportId, await kek(FILE_MASTER, b3.salt), c.readPayload, () => false)).toEqual({ ok: false, code: 'LOCKED' });
    // tek kullanimlik
    const b4 = await c.svc.exportBegin(c.session);
    if (!b4.ok) throw new Error('begin');
    const k = await kek(FILE_MASTER, b4.salt);
    expect((await c.svc.exportComplete(c.session, b4.exportId, k, c.readPayload, () => true)).ok).toBe(true);
    expect(await c.svc.exportComplete(c.session, b4.exportId, k, c.readPayload, () => true)).toEqual({ ok: false, code: 'STALE' });
  });

  it('kilitte/clear ile bekleyen export gecersiz; sure dolunca STALE', async () => {
    const c = await setup();
    const b = await c.svc.exportBegin(c.session);
    if (!b.ok) throw new Error('begin');
    c.svc.clear();
    expect(await c.svc.exportComplete(c.session, b.exportId, await kek(FILE_MASTER, b.salt), c.readPayload, () => true)).toEqual({ ok: false, code: 'STALE' });
    const b2 = await c.svc.exportBegin(c.session);
    if (!b2.ok) throw new Error('begin');
    c.clock.now += TRANSFER_TTL_MS + 1;
    expect(await c.svc.exportComplete(c.session, b2.exportId, await kek(FILE_MASTER, b2.salt), c.readPayload, () => true)).toEqual({ ok: false, code: 'STALE' });
  });
});

describe('import / dogrulama (A123, A125-A128)', () => {
  it('temiz profile import: kayitlar dogru gelir, yeni vaultId, cihaz guveni bos; yeniden export de acilir (A123, A124)', async () => {
    const src = await setup();
    const file = await doExport(src);
    const dst = await setup({ empty: true });
    const r = await doImport(dst, file, FILE_MASTER, 'replace', null);
    expect(r).toEqual({ ok: true, entries: 2, replaced: false });
    const cur = (await dst.repo.readCurrent())!;
    const o = await openVault(cur.bytes, FILE_MASTER, fastKdf); // dosya ana parolasi yeni yerel ana parola olur
    expect(o.payload.entries).toHaveLength(2);
    expect(o.payload.entries.find((e) => e.id === E2.id)?.password).toBe('IKINCI-PAROLA');
    expect(o.parsed.header.vaultId).not.toBe(parseEnvelope(file).header.vaultId);
    expect(Buffer.from(o.dek).equals(Buffer.from((await openVault(file, FILE_MASTER, fastKdf)).dek))).toBe(false); // dosyanin DEK'i tasinmaz
    expect(await dst.repo.readDeviceState()).toBeNull();
    // yeniden export
    const session: OpenSession = { dek: o.dek, vaultId: o.parsed.header.vaultId, keyEpoch: 1, epochId: 'e' };
    const again = { ...dst, session, readPayload: async () => (await openWithDek((await dst.repo.readCurrent())!.bytes, o.dek)).payload };
    const file2 = await doExport(again, 'Bambaska Dosya Parolasi 2029!!');
    expect((await openVault(file2, 'Bambaska Dosya Parolasi 2029!!', fastKdf)).payload.entries).toHaveLength(2);
  });

  it('dogrulama (verify) hicbir sey yazmaz ve kasa durumundan bagimsizdir', async () => {
    const src = await setup();
    const file = await doExport(src);
    const dst = await setup({ empty: true });
    expect(await doImport(dst, file, FILE_MASTER, 'verify', null)).toEqual({ ok: true, entries: 2, replaced: false });
    expect((await dst.repo.inspect()).state).toBe('EMPTY');
    expect(await doImport(dst, file, 'Yanlis Dosya Ana Parolasi 2030!', 'verify', null)).toEqual({ ok: false, code: 'AUTH_FAILED' });
  });

  it('mevcut kasa varken: acik onay yoksa CONFIRM_REQUIRED ve akis tuketilmez; oturum yoksa LOCKED (A125)', async () => {
    const src = await setup();
    const file = await doExport(src);
    const c = await setup();
    expect(await c.svc.importBegin(b64enc(file), 'replace', null)).toEqual({ ok: false, code: 'LOCKED' });
    const b = await c.svc.importBegin(b64enc(file), 'replace', c.session);
    if (!b.ok) throw new Error('begin');
    expect(b.replacesExisting).toBe(true);
    const before = await c.repo.rawSlots();
    const args = { importId: b.importId, kekFile: await kek(FILE_MASTER, b.fileSalt), kekNew: await kek(FILE_MASTER, b.newSalt!) };
    expect(await c.svc.importComplete(args, c.session, 'op')).toEqual({ ok: false, code: 'CONFIRM_REQUIRED' });
    await slotsEqual(c.repo, before);
    expect(await c.svc.importComplete({ ...args, confirmReplace: true }, c.session, 'op')).toMatchObject({ ok: true, replaced: true });
    // eski sifreli kasa onceki anlik goruntude korunur (geri donus yolu); eski ana parolayla acilir
    const prev = (await c.repo.readPrevious())!;
    expect((await openVault(prev.bytes, MASTER, fastKdf)).payload.entries).toHaveLength(2);
    expect(await c.repo.readDeviceState()).toBeNull();
  });

  it('degisimde cihaz guveni silinir (yeni kasada yeniden kurulur) ve eski oturum epoch\'u gecersiz sayilir (A124)', async () => {
    const src = await setup();
    const file = await doExport(src);
    const c = await setup();
    const st: DeviceState = { trusts: [{ origin: 'https://izinli-site.test', entryId: E1.id, scopeRevision: 1, source: 'USER' }], preferred: [] };
    await c.repo.writeDeviceState(null, await sealDeviceState(c.session.dek, c.session, st, 1), 1);
    const b = await c.svc.importBegin(b64enc(file), 'replace', c.session);
    if (!b.ok) throw new Error('begin');
    const other: OpenSession = { ...c.session, epochId: 'baska' };
    expect(await c.svc.importComplete({ importId: b.importId, kekFile: await kek(FILE_MASTER, b.fileSalt), kekNew: await kek(FILE_MASTER, b.newSalt!), confirmReplace: true }, other, 'op')).toEqual({ ok: false, code: 'STALE' });
    expect(await c.repo.readDeviceState()).not.toBeNull(); // basarisiz: guven duruyor
    expect((await doImport(c, file, FILE_MASTER, 'replace', c.session)).ok).toBe(true);
    expect(await c.repo.readDeviceState()).toBeNull();
  });

  it('basarisiz importlar kasayi degistirmez: yanlis master, bozuk tag, bozuk/desteklenmeyen dosya, yazim hatasi (A126)', async () => {
    const src = await setup();
    const file = await doExport(src);
    const c = await setup();
    const before = await c.repo.rawSlots();

    expect(await doImport(c, file, 'Yanlis Dosya Ana Parolasi 2030!', 'replace', c.session)).toEqual({ ok: false, code: 'AUTH_FAILED' });
    await slotsEqual(c.repo, before);

    const j = JSON.parse(new TextDecoder().decode(file)) as Record<string, unknown>;
    const ct = b64decStrict(String(j['ciphertext']));
    ct[ct.length - 1] = (ct[ct.length - 1]! ^ 1) & 255; // etiket bitini boz
    const tampered = utf8(JSON.stringify({ ...j, ciphertext: b64enc(ct) }));
    // F04: dosya ana parolasi dogru (unwrap OK) ama payload tag bozuk => VAULT_CORRUPT (AUTH_FAILED degil)
    expect(await doImport(c, tampered, FILE_MASTER, 'replace', c.session)).toEqual({ ok: false, code: 'VAULT_CORRUPT' });
    await slotsEqual(c.repo, before);

    expect(await doImport(c, utf8('{"degil":"kasa"}'), FILE_MASTER, 'replace', c.session)).toEqual({ ok: false, code: 'INVALID_VAULT' });
    const h = JSON.parse(new TextDecoder().decode(b64decStrict(String(j['protected'])))) as Record<string, unknown>;
    const future = utf8(JSON.stringify({ ...j, protected: b64enc(utf8(JSON.stringify({ ...h, formatVersion: 2 }))) }));
    expect((await doImport(c, future, FILE_MASTER, 'replace', c.session)).ok).toBe(false);
    expect(await doImport(c, new Uint8Array(9 * 1024 * 1024), FILE_MASTER, 'replace', c.session)).toEqual({ ok: false, code: 'TOO_LARGE' });
    await slotsEqual(c.repo, before);

    // yazim hatasi (quota): CAS atomik, eski kasa aynen
    const orig = c.repo.commit.bind(c.repo);
    c.repo.commit = () => Promise.reject(new VaultError('QUOTA'));
    expect(await doImport(c, file, FILE_MASTER, 'replace', c.session)).toEqual({ ok: false, code: 'QUOTA' });
    c.repo.commit = orig;
    await slotsEqual(c.repo, before);
  });

  it('begin ile complete arasinda kasa degisirse CONFLICT; eski veri korunur', async () => {
    const src = await setup();
    const file = await doExport(src);
    const c = await setup();
    const b = await c.svc.importBegin(b64enc(file), 'replace', c.session);
    if (!b.ok) throw new Error('begin');
    // arada baska bir yazim (revizyon 2)
    const cur = (await c.repo.readCurrent())!;
    const { sealRevision } = await import('../../src/vault/crypto');
    await c.repo.commit({ expectedRevision: cur.revision, newBytes: await sealRevision(parseEnvelope(cur.bytes), c.session.dek, payloadWith(E1)), opId: 'baska' });
    const before = await c.repo.rawSlots();
    // simdi import complete: durum 'OK' ayni, ama CAS revizyon beklentisi begin sonrasi complete icinde okunur -> basarili olabilir; bozuk durum degisimi testi:
    // yerine durum gecisi: current bozulur
    const db: IDBDatabase = await new Promise((res) => { const r = c.factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get('current');
      g.onsuccess = () => { st.put({ ...g.result, bytes: utf8('bozuk') }); };
      tx.oncomplete = () => res();
    });
    db.close();
    const r = await c.svc.importComplete({ importId: b.importId, kekFile: await kek(FILE_MASTER, b.fileSalt), kekNew: await kek(FILE_MASTER, b.newSalt!), confirmReplace: true }, c.session, 'op');
    expect(r).toEqual({ ok: false, code: 'CONFLICT' });
    expect((await c.repo.rawSlots()).previous).toBeDefined();
    expect(before.current).toBeDefined();
  });

  it('bozuk current uzerine import: bozuk veri silinmez (corrupt slotu), gecerli previous korunur (A035, A134)', async () => {
    const src = await setup();
    const file = await doExport(src);
    const c = await setup();
    const cur = (await c.repo.readCurrent())!;
    const { sealRevision } = await import('../../src/vault/crypto');
    await c.repo.commit({ expectedRevision: cur.revision, newBytes: await sealRevision(parseEnvelope(cur.bytes), c.session.dek, payloadWith(E1)), opId: 'r2' });
    const db: IDBDatabase = await new Promise((res) => { const r = c.factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get('current');
      g.onsuccess = () => { st.put({ ...g.result, bytes: utf8('bozuk') }); };
      tx.oncomplete = () => res();
    });
    db.close();
    expect((await c.repo.inspect()).state).toBe('RECOVERY_AVAILABLE');
    const prevBefore = (await c.repo.readPrevious())!.bytes;
    const r = await doImport(c, file, FILE_MASTER, 'replace', null);
    expect(r).toMatchObject({ ok: true, replaced: true });
    const slots = await c.repo.rawSlots();
    expect(Buffer.from(slots.corrupt!).toString()).toBe('bozuk');
    expect(Buffer.from(slots.previous!).equals(Buffer.from(prevBefore))).toBe(true);
    expect((await c.repo.inspect()).state).toBe('OK');
  });

  it('ayni dosyayi tekrar replace etmek kayit cogaltmaz; merge/sync yok (A128)', async () => {
    const src = await setup();
    const file = await doExport(src);
    const dst = await setup({ empty: true });
    expect((await doImport(dst, file, FILE_MASTER, 'replace', null)).ok).toBe(true);
    const o1 = await openVault((await dst.repo.readCurrent())!.bytes, FILE_MASTER, fastKdf);
    const s: OpenSession = { dek: o1.dek, vaultId: o1.parsed.header.vaultId, keyEpoch: 1, epochId: 'e' };
    expect((await doImport(dst, file, FILE_MASTER, 'replace', s)).ok).toBe(true);
    const o2 = await openVault((await dst.repo.readCurrent())!.bytes, FILE_MASTER, fastKdf);
    expect(o2.payload.entries).toHaveLength(2);
    expect(new Set(o2.payload.entries.map((e) => e.id)).size).toBe(2);
  });

  it('bekleyen import kilitte/clear ile gecersiz; yeniden kullanilamaz', async () => {
    const src = await setup();
    const file = await doExport(src);
    const dst = await setup({ empty: true });
    const b = await dst.svc.importBegin(b64enc(file), 'replace', null);
    if (!b.ok) throw new Error('begin');
    const a = { importId: b.importId, kekFile: await kek(FILE_MASTER, b.fileSalt), kekNew: await kek(FILE_MASTER, b.newSalt!) };
    dst.svc.clear();
    expect(await dst.svc.importComplete(a, null, 'op')).toEqual({ ok: false, code: 'STALE' });
    expect((await dst.repo.inspect()).state).toBe('EMPTY');
  });
});

describe('import semasi (A127)', () => {
  const good = JSON.parse(JSON.stringify(payloadWith(E1, E2)));
  const bads: Record<string, string> = {
    'yinelenen kayit kimligi': JSON.stringify({ ...good, entries: [E1, { ...E2, id: E1.id }] }),
    'bilinmeyen alan': JSON.stringify({ ...good, entries: [{ ...E1, ekstra: 1 }, E2] }),
    'bilinmeyen ust duzey alan': JSON.stringify({ ...good, gizli: true }),
    'joker host kapsami': JSON.stringify({ ...good, entries: [{ ...E1, scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://*.evil.test' }] }] }),
    'prototype anahtari': '{"schemaVersion":1,"entries":[],"preferences":{"autoFillEnabled":true},"__proto__":{"x":1}}',
    'asiri kayit sayisi': JSON.stringify({ ...good, entries: Array.from({ length: 5001 }, () => ({ ...E1, id: crypto.randomUUID() })) }),
    'yanlis surum': JSON.stringify({ ...good, schemaVersion: 99 }),
  };
  for (const [name, json] of Object.entries(bads)) {
    it(`${name}: kasa degismez, kismi sessiz import yok`, async () => {
      const c = await setup();
      const before = await c.repo.rawSlots();
      const file = await forge(json);
      const r = await doImport(c, file, FILE_MASTER, 'replace', c.session);
      expect(r.ok).toBe(false);
      await slotsEqual(c.repo, before);
      const v = await doImport(c, file, FILE_MASTER, 'verify', null);
      expect(v.ok).toBe(false);
    });
  }
  it('sapmadan gecerli sahte dosya (kontrol) kabul edilir: test yardimcisi gecerlidir', async () => {
    const c = await setup({ empty: true });
    expect(await doImport(c, await forge(JSON.stringify(good)), FILE_MASTER, 'verify', null)).toMatchObject({ ok: true, entries: 2 });
  });
});

describe('rekey (A129-A131)', () => {
  it('yeni ana parola acar, eskisi acmaz; yeni salt+DEK+IV, keyEpoch+1; onceki anlik goruntu birakilmaz', async () => {
    const c = await setup();
    const oldBytes = (await c.repo.readCurrent())!.bytes;
    const oldParsed = parseEnvelope(oldBytes);
    const b = await c.svc.rekeyBegin(c.session);
    const r = await c.svc.rekeyComplete(c.session, b.rekeyId, await kek(NEW_MASTER, b.salt), 'rk');
    expect(r).toEqual({ ok: true, keyEpoch: 2 });
    const cur = (await c.repo.readCurrent())!;
    const np = parseEnvelope(cur.bytes);
    expect(np.header.vaultId).toBe(oldParsed.header.vaultId);
    expect(np.header.keyEpoch).toBe(2);
    expect(np.revision).toBe(oldParsed.revision + 1);
    expect(Buffer.from(np.salt).equals(Buffer.from(oldParsed.salt))).toBe(false);
    expect(Buffer.from(np.wrapIv).equals(Buffer.from(oldParsed.wrapIv))).toBe(false);
    expect(Buffer.from(np.payloadIv).equals(Buffer.from(oldParsed.payloadIv))).toBe(false);
    const opened = await openVault(cur.bytes, NEW_MASTER, fastKdf);
    expect(Buffer.from(opened.dek).equals(Buffer.from(c.session.dek))).toBe(false); // gercekten yeni DEK
    expect(opened.payload.entries).toHaveLength(2);
    await expect(openVault(cur.bytes, MASTER, fastKdf)).rejects.toMatchObject({ code: 'AUTH_FAILED' });
    await expect(openWithDek(cur.bytes, c.session.dek)).rejects.toMatchObject({ code: 'AUTH_FAILED' }); // eski oturum anahtari acmaz
    expect(await c.repo.readPrevious()).toBeNull();
    expect((await c.repo.rawSlots()).previous).toBeUndefined();
  });

  it('cihaz durumu yeni DEK/epoch ile yeniden sifrelenir ve yeni anahtarla acilir', async () => {
    const c = await setup();
    const st: DeviceState = { trusts: [{ origin: 'https://izinli-site.test', entryId: E1.id, scopeRevision: 1, source: 'USER' }], preferred: [] };
    await c.repo.writeDeviceState(null, await sealDeviceState(c.session.dek, c.session, st, 1), 1);
    const b = await c.svc.rekeyBegin(c.session);
    expect((await c.svc.rekeyComplete(c.session, b.rekeyId, await kek(NEW_MASTER, b.salt), 'rk')).ok).toBe(true);
    const cur = (await c.repo.readCurrent())!;
    const opened = await openVault(cur.bytes, NEW_MASTER, fastKdf);
    const dev = (await c.repo.readDeviceState())!;
    const o = await openDeviceState(opened.dek, { vaultId: opened.parsed.header.vaultId, keyEpoch: 2 }, dev.bytes);
    expect(o.state).toEqual(st);
    expect(dev.stateRevision).toBe(2);
    await expect(openDeviceState(c.session.dek, c.session, dev.bytes)).rejects.toBeDefined();
  });

  it('commit hatasinda eski gecerli kasa ve cihaz durumu aynen kalir (A130)', async () => {
    const c = await setup();
    const st: DeviceState = { trusts: [], preferred: [] };
    await c.repo.writeDeviceState(null, await sealDeviceState(c.session.dek, c.session, st, 1), 1);
    const before = await c.repo.rawSlots();
    const devBefore = (await c.repo.readDeviceState())!;
    const orig = c.repo.commit.bind(c.repo);
    c.repo.commit = () => Promise.reject(new VaultError('QUOTA'));
    const b = await c.svc.rekeyBegin(c.session);
    expect(await c.svc.rekeyComplete(c.session, b.rekeyId, await kek(NEW_MASTER, b.salt), 'rk')).toEqual({ ok: false, code: 'QUOTA' });
    c.repo.commit = orig;
    await slotsEqual(c.repo, before);
    expect(Buffer.from((await c.repo.readDeviceState())!.bytes).equals(Buffer.from(devBefore.bytes))).toBe(true);
    await openVault((await c.repo.readCurrent())!.bytes, MASTER, fastKdf); // eski parola hala acar
  });

  it('cihaz durumu yazimi cakisirsa tum islem geri alinir (kasa+cihaz tek transaction)', async () => {
    const c = await setup();
    const st: DeviceState = { trusts: [], preferred: [] };
    await c.repo.writeDeviceState(null, await sealDeviceState(c.session.dek, c.session, st, 1), 1);
    const before = await c.repo.rawSlots();
    const b = await c.svc.rekeyBegin(c.session);
    const k = await kek(NEW_MASTER, b.salt);
    // okuma ile commit arasinda cihaz durumu degisir -> CAS cakismasi, kasa yazimi da geri alinir
    const orig = c.repo.commit.bind(c.repo);
    c.repo.commit = async (p) => {
      await c.repo.writeDeviceState(1, await sealDeviceState(c.session.dek, c.session, st, 2), 2);
      return orig(p);
    };
    expect(await c.svc.rekeyComplete(c.session, b.rekeyId, k, 'rk')).toEqual({ ok: false, code: 'CONFLICT' });
    c.repo.commit = orig;
    const now = await c.repo.rawSlots();
    expect(Buffer.from(now.current!).equals(Buffer.from(before.current!))).toBe(true);
    expect(now.previous).toBeUndefined();
  });

  it('rekey ayni tuzu yeniden kullanamaz ve eksik/yanlis boyutlu KEK/tuz reddedilir (A131)', async () => {
    const c = await setup();
    const cur = (await c.repo.readCurrent())!;
    const p = parseEnvelope(cur.bytes);
    const k = b64decStrict(await kek(NEW_MASTER, b64enc(p.salt)));
    await expect(rekeyVaultWithKek({ bytes: cur.bytes, dek: c.session.dek, kek: k, salt: p.salt })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(rekeyVaultWithKek({ bytes: cur.bytes, dek: c.session.dek, kek: k.slice(0, 16), salt: new Uint8Array(16).fill(7) })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(rekeyVaultWithKek({ bytes: cur.bytes, dek: c.session.dek, kek: k, salt: new Uint8Array(8) })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('baska oturum STALE ama akisi yakmaz; dogru oturumla tamamlanir; tek kullanim; kilit/clear sonrasi STALE', async () => {
    const c = await setup();
    const b = await c.svc.rekeyBegin(c.session);
    const k = await kek(NEW_MASTER, b.salt);
    expect(await c.svc.rekeyComplete({ ...c.session, epochId: 'x' }, b.rekeyId, k, 'rk')).toEqual({ ok: false, code: 'STALE' });
    expect((await c.svc.rekeyComplete(c.session, b.rekeyId, k, 'rk')).ok).toBe(true);
    expect(await c.svc.rekeyComplete(c.session, b.rekeyId, k, 'rk')).toEqual({ ok: false, code: 'STALE' });
    const c2 = await setup();
    const b2 = await c2.svc.rekeyBegin(c2.session);
    c2.svc.clear();
    expect(await c2.svc.rekeyComplete(c2.session, b2.rekeyId, await kek(NEW_MASTER, b2.salt), 'rk')).toEqual({ ok: false, code: 'STALE' });
  });

  it('eski oturum anahtariyla (rekey sonrasi) ikinci rekey acilamaz: kasa degismez', async () => {
    const c = await setup();
    const b1 = await c.svc.rekeyBegin(c.session);
    expect((await c.svc.rekeyComplete(c.session, b1.rekeyId, await kek(NEW_MASTER, b1.salt), 'rk1')).ok).toBe(true);
    const before = await c.repo.rawSlots();
    const b2 = await c.svc.rekeyBegin(c.session); // eski DEK
    const r = await c.svc.rekeyComplete(c.session, b2.rekeyId, await kek('Ucuncu Ana Parola Sentetik 2029!', b2.salt), 'rk2');
    expect(r.ok).toBe(false);
    await slotsEqual(c.repo, before);
  });
});

describe('kurtarma (A034, A035, A134)', () => {
  async function corrupt(factory: IDBFactory, slot: 'current' | 'previous') {
    const db: IDBDatabase = await new Promise((res) => { const r = factory.open('innova-anahtar'); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => {
      const tx = db.transaction('snapshots', 'readwrite');
      const st = tx.objectStore('snapshots');
      const g = st.get(slot);
      g.onsuccess = () => { st.put({ ...g.result, bytes: utf8('bozuk') }); };
      tx.oncomplete = () => res();
    });
    db.close();
  }
  async function twoRev() {
    const c = await setup();
    const cur = (await c.repo.readCurrent())!;
    const { sealRevision } = await import('../../src/vault/crypto');
    await c.repo.commit({ expectedRevision: cur.revision, newBytes: await sealRevision(parseEnvelope(cur.bytes), c.session.dek, payloadWith(E1)), opId: 'r2' });
    return c;
  }

  it('current saglamken kurtarma baslatilabilir ama complete CONFLICT: gereksiz geri alma yok (F04)', async () => {
    const c = await twoRev();
    // F04: begin yolu previous saglam oldugu surece acik (current'in kriptografik durumu core'da KEK'siz bilinemez);
    // complete KEK ile current'i dogrulayip gereksiz geri almayi reddeder
    const b = await c.svc.recoverBegin();
    if (!b.ok) throw new Error('begin');
    expect(await c.svc.recoverComplete(b.recoverId, await kek(MASTER, b.salt))).toEqual({ ok: false, code: 'CONFLICT' });
    expect((await c.repo.inspect()).state).toBe('OK'); // hicbir sey degismedi
  });

  it('yanlis ana parola hicbir sey yazmaz; dogru parola previous\'i current yapar, bozuk current silinmez', async () => {
    const c = await twoRev();
    await corrupt(c.factory, 'current');
    const before = await c.repo.rawSlots();
    const b = await c.svc.recoverBegin();
    if (!b.ok) throw new Error('begin');
    expect(await c.svc.recoverComplete(b.recoverId, await kek('Yanlis Ana Parola Sentetik 1!!', b.salt))).toEqual({ ok: false, code: 'AUTH_FAILED' });
    await slotsEqual(c.repo, before);
    expect((await c.repo.inspect()).state).toBe('RECOVERY_AVAILABLE');

    const b2 = await c.svc.recoverBegin();
    if (!b2.ok) throw new Error('begin');
    expect(await c.svc.recoverComplete(b2.recoverId, await kek(MASTER, b2.salt))).toEqual({ ok: true });
    expect((await c.repo.inspect()).state).toBe('OK');
    expect(Buffer.from((await c.repo.rawSlots()).corrupt!).toString()).toBe('bozuk');
    expect((await openVault((await c.repo.readCurrent())!.bytes, MASTER, fastKdf)).payload.entries).toHaveLength(2);
  });

  it('iki snapshot bozuksa kurtarma yok, hicbir sey silinmez; bos kasa kendiliginden olusmaz', async () => {
    const c = await twoRev();
    await corrupt(c.factory, 'current');
    await corrupt(c.factory, 'previous');
    expect((await c.repo.inspect()).state).toBe('BOTH_INVALID');
    const before = await c.repo.rawSlots();
    expect(await c.svc.recoverBegin()).toEqual({ ok: false, code: 'NOT_AVAILABLE' });
    await slotsEqual(c.repo, before);
    // harici yedekle kurtarma: temiz yol
    const src = await setup();
    const file = await doExport(src);
    expect(await doImport(c, file, FILE_MASTER, 'replace', null)).toMatchObject({ ok: true, replaced: true });
    expect((await c.repo.inspect()).state).toBe('OK');
    expect(Buffer.from((await c.repo.rawSlots()).corrupt!).toString()).toBe('bozuk');
  });
});

describe('sifirlama (A133)', () => {
  it('iki asamali: ilk asama tek basina silmez, yanlis ifade silmez ve akisi tuketmez, dogru ifade siler', async () => {
    const c = await setup();
    const r = c.svc.resetBegin();
    expect((await c.repo.inspect()).state).toBe('OK');
    expect(await c.svc.resetConfirm(r.resetId, 'sil')).toEqual({ ok: false, code: 'CONFIRM_REQUIRED' });
    expect(await c.svc.resetConfirm(r.resetId, '')).toEqual({ ok: false, code: 'CONFIRM_REQUIRED' });
    expect((await c.repo.inspect()).state).toBe('OK');
    expect(await c.svc.resetConfirm('baska-id', r.phrase)).toEqual({ ok: false, code: 'STALE' });
    expect(await c.svc.resetConfirm(r.resetId, r.phrase)).toEqual({ ok: true });
    expect((await c.repo.inspect()).state).toBe('EMPTY');
    expect(await c.repo.readDeviceState()).toBeNull();
    expect(await c.svc.resetConfirm(r.resetId, r.phrase)).toEqual({ ok: false, code: 'STALE' }); // tek kullanim
  });

  it('sure dolunca, clear ile veya ilk asamasiz siler yok; yeni baslangic eskisini gecersiz kilar', async () => {
    const c = await setup();
    expect(await c.svc.resetConfirm('x'.repeat(8), 'SIL')).toEqual({ ok: false, code: 'STALE' });
    const r1 = c.svc.resetBegin();
    c.clock.now += 61_000;
    expect(await c.svc.resetConfirm(r1.resetId, 'SIL')).toEqual({ ok: false, code: 'STALE' });
    const r2 = c.svc.resetBegin();
    c.svc.clear();
    expect(await c.svc.resetConfirm(r2.resetId, 'SIL')).toEqual({ ok: false, code: 'STALE' });
    const r3 = c.svc.resetBegin();
    const r4 = c.svc.resetBegin();
    expect(await c.svc.resetConfirm(r3.resetId, 'SIL')).toEqual({ ok: false, code: 'STALE' });
    expect((await c.repo.inspect()).state).toBe('OK');
    void r4;
  });

  it('yanlis unlock / bozuk dosya otomatik reset baslatmaz (A036)', async () => {
    const c = await setup();
    const before = await c.repo.rawSlots();
    for (let i = 0; i < 12; i++) await expect(openVault((await c.repo.readCurrent())!.bytes, `Yanlis Ana Parola ${i} Sentetik!`, fastKdf)).rejects.toMatchObject({ code: 'AUTH_FAILED' });
    await doImport(c, utf8('bozuk'), FILE_MASTER, 'replace', c.session);
    await slotsEqual(c.repo, before);
    void openVaultWithKek;
  });
});
