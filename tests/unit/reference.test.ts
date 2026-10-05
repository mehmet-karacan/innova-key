import { argon2id } from 'hash-wasm';
import { createHash, webcrypto } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ref = JSON.parse(readFileSync(new URL('../reference/reference-vectors.json', import.meta.url), 'utf8'));
const hex = (b: Uint8Array) => Buffer.from(b).toString('hex');
const fromHex = (h: string) => new Uint8Array(Buffer.from(h, 'hex'));

describe('Ek A bagimsiz referanslar (hash-wasm / WebCrypto)', () => {
  it('REF-KDF-01 Argon2id', async () => {
    const v = ref.argon2id[0];
    const out = await argon2id({
      password: fromHex(v.passwordBytesHex), salt: fromHex(v.saltHex),
      parallelism: v.parallelism, iterations: v.iterations, memorySize: v.memoryKiB,
      hashLength: v.outputBytes, outputType: 'hex',
    });
    expect(out).toBe(v.expectedHex);
  }, 60000);

  it('REF-KDF-02 Unicode NFC girdisi', async () => {
    const v = ref.argon2id[1];
    const raw = 'İnnova - yalnızca test - güvenlik'.normalize('NFC');
    expect(raw).toBe(v.normalizedUtf8);
    expect(hex(new TextEncoder().encode(raw))).toBe(v.normalizedBytesHex);
    const out = await argon2id({
      password: raw, salt: fromHex(v.saltHex),
      parallelism: v.parallelism, iterations: v.iterations, memorySize: v.memoryKiB,
      hashLength: v.outputBytes, outputType: 'hex',
    });
    expect(out).toBe(v.expectedHex);
  }, 60000);

  it('REF-AEAD-01 AES-256-GCM', async () => {
    const a = ref.aesGcm;
    const key = await webcrypto.subtle.importKey('raw', fromHex(a.keyHex), 'AES-GCM', false, ['encrypt', 'decrypt']);
    const p = { name: 'AES-GCM', iv: fromHex(a.ivHex), additionalData: fromHex(a.aadHex), tagLength: a.tagBits };
    const ct = new Uint8Array(await webcrypto.subtle.encrypt(p, key, fromHex(a.plaintextHex)));
    expect(hex(ct)).toBe(a.ciphertextWithTagHex);
    const pt = new Uint8Array(await webcrypto.subtle.decrypt(p, key, ct));
    expect(hex(pt)).toBe(a.plaintextHex);
    ct[0]! ^= 1;
    await expect(webcrypto.subtle.decrypt(p, key, ct)).rejects.toBeDefined();
  });

  it('REF-FORMAT-01 zarf SHA-256 ve header uzunlugu', () => {
    const e = ref.envelope;
    expect(Buffer.byteLength(e.headerUtf8)).toBe(e.headerByteLength);
    const canon = JSON.stringify(e.envelope);
    expect(createHash('sha256').update(canon).digest('hex')).toBe(e.envelopeUtf8Sha256);
  });
});
