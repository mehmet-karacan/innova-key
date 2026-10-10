import { createCipheriv, randomBytes as nodeRandom } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { aeadOpen, aeadSeal } from '../../src/vault/crypto';

/**
 * A012: AES-GCM icin BAGIMSIZ uygulama (OpenSSL, node:crypto) ile WebCrypto capraz denetimi + Wycheproof stilinde negatif vektorler.
 * Not: Wycheproof corpus'u indirilmedi (indirme izni gerekir); vektorler OpenSSL ile uretilir. Tam Wycheproof kosusu A012'nin
 * kapsami disinda birakilmistir ve kanitta bu sekilde belirtilir.
 */
const aad = (n: number) => nodeRandom(n);
const opensslSeal = (key: Buffer, iv: Buffer, pt: Buffer, ad: Buffer): Buffer => {
  const c = createCipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
  c.setAAD(ad);
  return Buffer.concat([c.update(pt), c.final(), c.getAuthTag()]);
};
const code = async (p: Promise<unknown>) => p.then(() => 'OK', (e: { code?: string }) => e.code ?? 'ERR');
const U = (b: Buffer) => new Uint8Array(b);

describe('AES-256-GCM: OpenSSL ile WebCrypto capraz denetimi (pozitif)', () => {
  it('rastgele 200 durum: OpenSSL sifreler -> aeadOpen acar; aeadSeal ayni baytlari uretir', { timeout: 60_000 }, async () => {
    for (let i = 0; i < 200; i++) {
      const key = nodeRandom(32);
      const iv = nodeRandom(12);
      const pt = nodeRandom(i % 97); // 0..96 bayt (bos dahil)
      const ad = aad(i % 41); // 0..40 bayt (bos dahil)
      const ref = opensslSeal(key, iv, pt, ad);
      expect(Buffer.from(await aeadOpen(U(key), U(iv), U(ref), U(ad))).equals(pt), `acma ${i}`).toBe(true);
      expect(Buffer.from(await aeadSeal(U(key), U(iv), U(pt), U(ad))).equals(ref), `sifreleme ${i}`).toBe(true);
    }
  });
});

describe('AES-256-GCM negatif vektorler (Wycheproof stili): hepsi AUTH_FAILED', () => {
  const key = nodeRandom(32);
  const iv = nodeRandom(12);
  const pt = Buffer.from('SENTETIK-GIZLI-ICERIK-0123456789');
  const ad = Buffer.from('INNVLT01:DATA\0baglam');
  const good = opensslSeal(key, iv, pt, ad);

  it('kontrol: degismemis vektor acilir', async () => {
    expect(await code(aeadOpen(U(key), U(iv), U(good), U(ad)))).toBe('OK');
  });
  it('ciphertext icinde tek bit degisimi (her bayt) reddedilir', async () => {
    for (let i = 0; i < good.length - 16; i++) {
      const bad = Buffer.from(good);
      bad[i] = bad[i]! ^ 0x01;
      expect(await code(aeadOpen(U(key), U(iv), U(bad), U(ad))), `ct bayt ${i}`).toBe('AUTH_FAILED');
    }
  });
  it('etiket (tag) icinde tek bit degisimi (16 bayt x 8 bit) reddedilir', async () => {
    for (let i = good.length - 16; i < good.length; i++) {
      for (let b = 0; b < 8; b++) {
        const bad = Buffer.from(good);
        bad[i] = bad[i]! ^ (1 << b);
        expect(await code(aeadOpen(U(key), U(iv), U(bad), U(ad))), `tag ${i}:${b}`).toBe('AUTH_FAILED');
      }
    }
  });
  it('kisaltilmis etiket, etiketsiz, bos ve 15 bayt girdi reddedilir', async () => {
    for (const n of [1, 4, 8, 12, 15]) expect(await code(aeadOpen(U(key), U(iv), U(good.subarray(0, good.length - n)), U(ad))), `kisaltma ${n}`).toBe('AUTH_FAILED');
    expect(await code(aeadOpen(U(key), U(iv), new Uint8Array(0), U(ad)))).toBe('AUTH_FAILED');
    expect(await code(aeadOpen(U(key), U(iv), U(good.subarray(0, 15)), U(ad)))).toBe('AUTH_FAILED');
  });
  it('uzatilmis girdi (ek bayt) ve ek etiket reddedilir', async () => {
    expect(await code(aeadOpen(U(key), U(iv), U(Buffer.concat([good, Buffer.from([0])])), U(ad)))).toBe('AUTH_FAILED');
    expect(await code(aeadOpen(U(key), U(iv), U(Buffer.concat([good, good.subarray(good.length - 16)])), U(ad)))).toBe('AUTH_FAILED');
  });
  it('yanlis AAD (bit, uzunluk, bos, farkli baglam) reddedilir', async () => {
    const flip = Buffer.from(ad);
    flip[0] = flip[0]! ^ 1;
    for (const bad of [flip, ad.subarray(0, ad.length - 1), Buffer.concat([ad, Buffer.from([0])]), Buffer.alloc(0), Buffer.from('INNVLT01:WRAP\0baglam')]) {
      expect(await code(aeadOpen(U(key), U(iv), U(good), U(bad)))).toBe('AUTH_FAILED');
    }
  });
  it('yanlis IV (tek bit, tamamen farkli) ve yanlis anahtar (tek bit) reddedilir', async () => {
    for (let i = 0; i < 12; i++) {
      const bad = Buffer.from(iv);
      bad[i] = bad[i]! ^ 0x80;
      expect(await code(aeadOpen(U(key), U(bad), U(good), U(ad))), `iv ${i}`).toBe('AUTH_FAILED');
    }
    for (let i = 0; i < 32; i++) {
      const bad = Buffer.from(key);
      bad[i] = bad[i]! ^ 0x01;
      expect(await code(aeadOpen(U(bad), U(iv), U(good), U(ad))), `anahtar ${i}`).toBe('AUTH_FAILED');
    }
  });
  it('sifir uzunluklu acik metin: bos ciphertext yalniz etiketle acilir, etiket bozulursa reddedilir', async () => {
    const e = opensslSeal(key, iv, Buffer.alloc(0), ad);
    expect(e.length).toBe(16);
    expect((await aeadOpen(U(key), U(iv), U(e), U(ad))).length).toBe(0);
    e[0] = e[0]! ^ 1;
    expect(await code(aeadOpen(U(key), U(iv), U(e), U(ad)))).toBe('AUTH_FAILED');
  });
  it('yanlis boyutlu anahtar WebCrypto tarafinda sessizce kabul edilmez', async () => {
    for (const n of [0, 15, 31, 33, 64]) expect(await code(aeadOpen(nodeRandom(n), U(iv), U(good), U(ad)))).toBe('AUTH_FAILED');
  });
});
