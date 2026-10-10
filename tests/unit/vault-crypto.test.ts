import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { b64decStrict, b64enc, fromHex, toHex, utf8 } from '../../src/vault/bytes';
import { createVault, type Kdf, normalizeMaster, openVault, openWithDek, rekeyVault, sealRevision } from '../../src/vault/crypto';
import { aadData, aadWrap, buildHeader, parseEnvelope, serializeEnvelope, serializeHeader } from '../../src/vault/format';
import { hashWasmKdf } from '../../src/vault/kdf-hashwasm';
import { decodePayload, emptyPayload, encodePayload, validatePayload } from '../../src/vault/schema';
import { entry, fastKdf, MASTER, payloadWith, range, seqRng } from '../helpers';

const ref = JSON.parse(readFileSync(new URL('../reference/reference-vectors.json', import.meta.url), 'utf8'));
const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string }) => e.code ?? 'THROWN');
const codeSync = (f: () => unknown) => {
  try {
    f();
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? 'THROWN';
  }
};

async function fresh(master = MASTER) {
  const { bytes, dek } = await createVault({ master, payload: payloadWith(entry()), kdf: fastKdf });
  return { bytes, dek, parsed: parseEnvelope(bytes) };
}

describe('A013 tam zarf referansi (REF-FORMAT-01)', () => {
  const e = ref.envelope;
  it('sabit girdilerle canonical zarf SHA-256 birebir eslesir (gercek Argon2id)', async () => {
    const rng = seqRng(range(0, 16), fromHex(e.dekHex), range(0xa0, 12), range(0xb0, 12));
    const { bytes } = await createVault({
      master: e.masterUtf8, payload: JSON.parse(e.payloadUtf8), kdf: hashWasmKdf, rng, vaultId: '00000000-0000-4000-8000-000000000001',
    });
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(e.envelopeUtf8Sha256);
    expect(Buffer.from(bytes).toString('utf8')).toBe(JSON.stringify(e.envelope));
  }, 60000);

  it('header, wrap AAD ve data AAD hash referansla ayni', () => {
    const p = parseEnvelope(utf8(JSON.stringify(e.envelope)));
    expect(Buffer.from(p.headerBytes).toString('utf8')).toBe(e.headerUtf8);
    expect(p.headerBytes.length).toBe(e.headerByteLength);
    expect(toHex(aadWrap(p.headerBytes))).toBe(e.wrapAadHex);
    expect(toHex(p.wrappedKey)).toBe(e.wrappedKeyHex);
    expect(createHash('sha256').update(aadData(p.headerBytes, p.wrappedKey, p.revision)).digest('hex')).toBe(e.dataAadSha256);
  });

  it('referans zarfi gercek ana parola ile acilir', async () => {
    const u = await openVault(utf8(JSON.stringify(e.envelope)), e.masterUtf8, hashWasmKdf);
    expect(toHex(u.dek)).toBe(e.dekHex);
    expect(u.payload.entries).toEqual([]);
  }, 60000);
});

describe('A015 Unicode siniri', () => {
  it('NFC esdegerleri acilir; trim/casefold uygulanmaz', async () => {
    const { bytes } = await createVault({ master: 'Café Sifresi Uzun 1', payload: emptyPayload(), kdf: fastKdf });
    expect(await code(openVault(bytes, 'Café Sifresi Uzun 1', fastKdf))).toBe('OK');
    expect(await code(openVault(bytes, 'Café Sifresi Uzun 1 ', fastKdf))).toBe('AUTH_FAILED');
    expect(await code(openVault(bytes, 'café sifresi uzun 1', fastKdf))).toBe('AUTH_FAILED');
  });

  it('site parolasi ve kullanici adi bayt olarak degismez', async () => {
    const pw = '  bosluk  é  ';
    const un = 'Kullanicí ';
    const { bytes, dek } = await createVault({ master: MASTER, payload: payloadWith(entry({ password: pw, username: un })), kdf: fastKdf });
    const { payload } = await openWithDek(bytes, dek);
    expect(payload.entries[0]!.password).toBe(pw);
    expect(payload.entries[0]!.username).toBe(un);
  });

  it('master siniri: <15 kod noktasi, >1024 bayt ve lone surrogate reddedilir; bosluk serbest', () => {
    expect(codeSync(() => normalizeMaster('kisa parola', 'create'))).toBe('INVALID_INPUT');
    expect(codeSync(() => normalizeMaster('a'.repeat(1025), 'unlock'))).toBe('INVALID_INPUT');
    expect(codeSync(() => normalizeMaster('x'.repeat(14) + '\ud800', 'create'))).toBe('INVALID_INPUT');
    expect(codeSync(() => normalizeMaster('on bes bosluklu !!', 'create'))).toBe('OK');
  });
});

describe('A016/A017/A018/A019 kimlik dogrulama ve butunluk', () => {
  it('yanlis ana parola AUTH_FAILED; girdi baytlari degismez', async () => {
    const { bytes } = await fresh();
    const copy = bytes.slice();
    expect(await code(openVault(bytes, 'yanlis ana parola 1234', fastKdf))).toBe('AUTH_FAILED');
    expect(Buffer.from(bytes).equals(Buffer.from(copy))).toBe(true);
  });

  it('header degeri degisimi (gecerli baska deger olsa da) authentication hatasi verir', async () => {
    const { bytes, parsed } = await fresh();
    for (const mutate of [
      () => buildHeader({ vaultId: crypto.randomUUID(), keyEpoch: parsed.header.keyEpoch, salt: parsed.salt, wrapIv: parsed.wrapIv }),
      () => buildHeader({ vaultId: parsed.header.vaultId, keyEpoch: parsed.header.keyEpoch + 1, salt: parsed.salt, wrapIv: parsed.wrapIv }),
    ]) {
      const t = serializeEnvelope({ ...parsed, headerBytes: serializeHeader(mutate()) });
      expect(await code(openVault(t, MASTER, fastKdf))).toBe('AUTH_FAILED');
    }
    expect(bytes.length).toBeGreaterThan(0);
  });

  it('baska kasanin wrappedKey alani kopyalanirsa reddedilir', async () => {
    const a = await fresh();
    const b = await fresh();
    const t = serializeEnvelope({ ...a.parsed, wrappedKey: b.parsed.wrappedKey });
    expect(await code(openVault(t, MASTER, fastKdf))).toBe('AUTH_FAILED');
  });

  it('wrappedKey, ciphertext, payloadIv ve revision degisimi reddedilir', async () => {
    // F04: anahtara bagli bozulma (wrappedKey tag) => AUTH_FAILED; kasa icerigine bagli bozulma
    // (ciphertext/payloadIv/revision) => VAULT_CORRUPT (unwrap basarili: parola dogru, veri bozuk)
    const { parsed } = await fresh();
    const flip = (b: Uint8Array, i = 0) => Uint8Array.from(b, (v, k) => (k === i ? v ^ 1 : v));
    const authFailed = [
      serializeEnvelope({ ...parsed, wrappedKey: flip(parsed.wrappedKey, 47) }), // wrap tag: anahtar dogrulanamaz
    ];
    const vaultCorrupt = [
      serializeEnvelope({ ...parsed, ciphertext: flip(parsed.ciphertext, 0) }),
      serializeEnvelope({ ...parsed, ciphertext: flip(parsed.ciphertext, parsed.ciphertext.length - 1) }), // tag
      serializeEnvelope({ ...parsed, payloadIv: flip(parsed.payloadIv) }),
      serializeEnvelope({ ...parsed, revision: parsed.revision + 1 }), // aadData bagli: unwrap OK, payload FAIL
    ];
    for (const c of authFailed) expect(await code(openVault(c, MASTER, fastKdf))).toBe('AUTH_FAILED');
    for (const c of vaultCorrupt) expect(await code(openVault(c, MASTER, fastKdf))).toBe('VAULT_CORRUPT');
  });
});

describe('A020/A021/A022/A023 surum, DoS ve canonical parsing', () => {
  it('saldirgan KDF parametreleri KDF cagrilmadan once reddedilir', async () => {
    const { parsed } = await fresh();
    const spy = vi.fn(fastKdf.derive);
    const kdf: Kdf = { derive: spy };
    const evil = (patch: object) => {
      const h = JSON.parse(Buffer.from(parsed.headerBytes).toString('utf8'));
      Object.assign(h.kdf, patch);
      return utf8(JSON.stringify({
        protected: b64enc(utf8(JSON.stringify(h))), wrappedKey: b64enc(parsed.wrappedKey), revision: 1,
        payloadIv: b64enc(parsed.payloadIv), ciphertext: b64enc(parsed.ciphertext),
      }));
    };
    for (const patch of [{ memoryKiB: 4294967295 }, { iterations: 1000 }, { parallelism: 255 }, { memoryKiB: 8 }, { outputBytes: 64 }, { version: 16 }, { name: 'argon2i' }]) {
      expect(['UNSUPPORTED_FORMAT', 'INVALID_VAULT']).toContain(await code(openVault(evil(patch), MASTER, kdf)));
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('bilinmeyen format/sifre/magic reddedilir', async () => {
    const { parsed } = await fresh();
    const base = JSON.parse(Buffer.from(parsed.headerBytes).toString('utf8'));
    const mk = (h: object) => utf8(JSON.stringify({
      protected: b64enc(utf8(JSON.stringify(h))), wrappedKey: b64enc(parsed.wrappedKey), revision: 1,
      payloadIv: b64enc(parsed.payloadIv), ciphertext: b64enc(parsed.ciphertext),
    }));
    expect(codeSync(() => parseEnvelope(mk({ ...base, formatVersion: 2 })))).toBe('UNSUPPORTED_FORMAT');
    expect(codeSync(() => parseEnvelope(mk({ ...base, magic: 'INNVLT02' })))).toBe('UNSUPPORTED_FORMAT');
    expect(codeSync(() => parseEnvelope(mk({ ...base, cipher: { name: 'AES-128-GCM', tagBits: 128 } })))).toBe('UNSUPPORTED_FORMAT');
    expect(codeSync(() => parseEnvelope(mk({ ...base, cipher: { name: 'AES-256-GCM', tagBits: 96 } })))).toBe('UNSUPPORTED_FORMAT');
  });

  it('canonical olmayan JSON/Base64 reddedilir', async () => {
    const { bytes } = await fresh();
    const text = Buffer.from(bytes).toString('utf8');
    const o = JSON.parse(text);
    const bad: Array<[string, Uint8Array]> = [
      ['BOM', Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), bytes])],
      ['trailing newline', utf8(text + '\n')],
      ['bosluk', utf8(JSON.stringify(o, null, 1))],
      ['bilinmeyen anahtar', utf8(JSON.stringify({ ...o, extra: 1 }))],
      ['yanlis sira', utf8(JSON.stringify({ wrappedKey: o.wrappedKey, protected: o.protected, revision: o.revision, payloadIv: o.payloadIv, ciphertext: o.ciphertext }))],
      ['yinelenen anahtar', utf8(text.replace('"revision":1', '"revision":1,"revision":1'))],
      ['revision 1.0', utf8(text.replace('"revision":1', '"revision":1.0'))],
      ['revision 1e0', utf8(text.replace('"revision":1', '"revision":1e0'))],
      ['revision -0', utf8(text.replace('"revision":1', '"revision":-0'))],
      ['revision 0', utf8(text.replace('"revision":1', '"revision":0'))],
      ['revision 2^32', utf8(text.replace('"revision":1', '"revision":4294967296'))],
      ['revision metin', utf8(text.replace('"revision":1', '"revision":"1"'))],
      ['base64url', utf8(JSON.stringify({ ...o, ciphertext: o.ciphertext.replace(/\+/g, '-').replace(/\//g, '_') + 'x' }))],
      ['padding yok', utf8(JSON.stringify({ ...o, payloadIv: o.payloadIv.replace(/=+$/, '') + 'A' }))],
      ['gecersiz UTF-8', Uint8Array.from([0x7b, 0xff, 0x7d])],
      ['dizi', utf8('[]')],
      ['null', utf8('null')],
      ['bos', new Uint8Array(0)],
    ];
    for (const [name, b] of bad) expect(['INVALID_VAULT', 'UNSUPPORTED_FORMAT'], name).toContain(codeSync(() => parseEnvelope(b)));
  });

  it('non-canonical base64 (artik bitler) ve uzunluk/UUID/boyut sinirlari', () => {
    expect(codeSync(() => b64decStrict('AB=='))).toBe('INVALID_VAULT'); // artik bitler sifir degil
    expect(codeSync(() => b64decStrict('AA=='))).toBe('OK');
    expect(codeSync(() => b64decStrict('AA'))).toBe('INVALID_VAULT');
    expect(codeSync(() => b64decStrict(' AA=='))).toBe('INVALID_VAULT');
    expect(codeSync(() => parseEnvelope(new Uint8Array(8 * 1024 * 1024 + 1)))).toBe('TOO_LARGE');
  });

  it('buyuk harfli UUID ve yanlis bayt uzunluklari reddedilir', async () => {
    const { parsed } = await fresh();
    const mk = (over: Partial<typeof parsed>) => serializeEnvelope({ ...parsed, ...over });
    expect(codeSync(() => parseEnvelope(mk({ wrappedKey: parsed.wrappedKey.subarray(0, 47) })))).toBe('INVALID_VAULT');
    expect(codeSync(() => parseEnvelope(mk({ payloadIv: new Uint8Array(13) })))).toBe('INVALID_VAULT');
    expect(codeSync(() => parseEnvelope(mk({ ciphertext: new Uint8Array(15) })))).toBe('INVALID_VAULT');
    const upper = serializeHeader({ ...parsed.header, vaultId: parsed.header.vaultId.toUpperCase() });
    expect(codeSync(() => parseEnvelope(mk({ headerBytes: upper })))).toBe('INVALID_VAULT');
  });
});

describe('A024 zayif fallback yok', () => {
  it('KDF hata verirse veya kisa cikti dondururse KDF_FAILED; cikti uretilmez', async () => {
    const boom: Kdf = { derive: async () => { throw new Error('wasm'); } };
    const short: Kdf = { derive: async () => new Uint8Array(16) };
    expect(await code(createVault({ master: MASTER, payload: emptyPayload(), kdf: boom }))).toBe('KDF_FAILED');
    expect(await code(createVault({ master: MASTER, payload: emptyPayload(), kdf: short }))).toBe('KDF_FAILED');
    const { bytes } = await fresh();
    expect(await code(openVault(bytes, MASTER, boom))).toBe('KDF_FAILED');
  });
});

describe('A014 rastgelelik ve IV', () => {
  it('uretim kaynaginda Math.random yok; rastgelelik crypto.getRandomValues', () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    for (const f of walk('src').filter((x) => /\.(ts|js)$/.test(x))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/Math\.random/);
    expect(readFileSync('src/vault/bytes.ts', 'utf8')).toMatch(/crypto\.getRandomValues/);
  });

  it('yeni kasalarda salt/DEK/IV farkli; ardisik ve eszamanli yazimlarda payload IV tekrari yok', async () => {
    const a = await fresh();
    const b = await fresh();
    expect(toHex(a.parsed.salt)).not.toBe(toHex(b.parsed.salt));
    expect(toHex(a.dek)).not.toBe(toHex(b.dek));
    expect(toHex(a.parsed.wrapIv)).not.toBe(toHex(b.parsed.wrapIv));

    const seen = new Set<string>([toHex(a.parsed.payloadIv)]);
    let cur = a.bytes;
    for (let i = 0; i < 500; i++) {
      cur = await sealRevision(parseEnvelope(cur), a.dek, emptyPayload());
      seen.add(toHex(parseEnvelope(cur).payloadIv));
    }
    const batch = await Promise.all(Array.from({ length: 500 }, () => sealRevision(a.parsed, a.dek, emptyPayload())));
    for (const x of batch) seen.add(toHex(parseEnvelope(x).payloadIv));
    expect(seen.size).toBe(1001);
  });
});

describe('rekey (D11)', () => {
  it('yeni salt/DEK/wrapIv, keyEpoch+1; eski parola yeni kasayi acmaz', async () => {
    const a = await fresh();
    const r = await rekeyVault({ bytes: a.bytes, dek: a.dek, newMaster: 'Yeni Ana Parola 2026 !!', kdf: fastKdf });
    const p = parseEnvelope(r.bytes);
    expect(p.header.keyEpoch).toBe(a.parsed.header.keyEpoch + 1);
    expect(p.header.vaultId).toBe(a.parsed.header.vaultId);
    expect(p.revision).toBe(a.parsed.revision + 1);
    expect(toHex(p.salt)).not.toBe(toHex(a.parsed.salt));
    expect(toHex(r.dek)).not.toBe(toHex(a.dek));
    expect(await code(openVault(r.bytes, MASTER, fastKdf))).toBe('AUTH_FAILED');
    const u = await openVault(r.bytes, 'Yeni Ana Parola 2026 !!', fastKdf);
    expect(u.payload.entries.length).toBe(1);
    expect(await code(openWithDek(r.bytes, a.dek))).toBe('AUTH_FAILED'); // eski DEK artik gecersiz
  });
});

describe('A025 payload semasi', () => {
  it('limitler, tekil UUID, scope ve prototype anahtarlari', () => {
    const ok = entry();
    expect(codeSync(() => validatePayload(payloadWith(ok, { ...ok })))).toBe('INVALID_VAULT'); // ayni id
    expect(codeSync(() => validatePayload({ ...payloadWith(ok), schemaVersion: 2 }))).toBe('UNSUPPORTED_FORMAT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ title: '' }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ title: 'a'.repeat(257) }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ password: 'p'.repeat(8193) }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ notes: 'n'.repeat(16385) }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ tags: Array(17).fill('t') }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ scopes: [] }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ scopeRevision: 0 }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ scopes: [{ type: 'EXACT_ORIGIN', origin: 'http://ornek.test' }] }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ scopes: [{ type: 'EXACT_ORIGIN', origin: 'https://ornek.test/yol' }] }))))).toBe('INVALID_VAULT');
    for (const o of ['https://*.ornek.test', 'https://a*.ornek.test', 'https://ornek.test.', 'https://exa_mple.test']) {
      expect(codeSync(() => validatePayload(payloadWith(entry({ scopes: [{ type: 'EXACT_ORIGIN', origin: o }] })))), o).toBe('INVALID_VAULT'); // joker/gecersiz host kapsami kaydedilemez
    }
    expect(codeSync(() => validatePayload(payloadWith(entry({ scopes: [{ type: 'EXACT_PATH', origin: 'https://ornek.test', pathname: '/a/../b' }] }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ scopes: [{ type: 'EXACT_PATH', origin: 'https://ornek.test', pathname: '/a?x=1' }] }))))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith(entry({ scopes: [{ type: 'EXACT_PATH', origin: 'https://ornek.test:8443', pathname: '/giris', usernameOverride: 'x' }, { type: 'CORPORATE_INNOVA' }] }))))).toBe('OK');
  });

  it('prototype/teknik anahtarlar ve bilinmeyen alanlar reddedilir', () => {
    const p = JSON.parse('{"schemaVersion":1,"entries":[],"preferences":{"autoFillEnabled":true},"__proto__":{"x":1}}');
    expect(codeSync(() => validatePayload(p))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload({ ...payloadWith(), extra: 1 }))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload({ ...payloadWith(), preferences: { autoFillEnabled: 'evet' } }))).toBe('INVALID_VAULT');
    expect(codeSync(() => validatePayload(payloadWith({ ...entry(), constructor: 1 } as never)))).toBe('INVALID_VAULT');
  });

  it('5000 kayit siniri ve 4 MiB toplam sinir birlikte uygulanir', () => {
    const many = Array.from({ length: 5001 }, () => entry());
    expect(codeSync(() => validatePayload(payloadWith(...many)))).toBe('LIMIT');
    // Her kayit alan limiti icinde (~16 KiB not + 8 KiB parola) ama toplam > 4 MiB
    const fat = Array.from({ length: 200 }, () => entry({ notes: 'n'.repeat(16384), password: 'p'.repeat(8192), username: 'u'.repeat(1024) }));
    expect(codeSync(() => encodePayload(payloadWith(...fat)))).toBe('TOO_LARGE');
  });

  it('decodePayload BOM, bozuk UTF-8 ve fazla boyutu reddeder', () => {
    expect(codeSync(() => decodePayload(Uint8Array.from([0xef, 0xbb, 0xbf, 0x7b, 0x7d])))).toBe('INVALID_VAULT');
    expect(codeSync(() => decodePayload(Uint8Array.from([0xff])))).toBe('INVALID_VAULT');
    expect(codeSync(() => decodePayload(new Uint8Array(4 * 1024 * 1024 + 1)))).toBe('TOO_LARGE');
  });
});
