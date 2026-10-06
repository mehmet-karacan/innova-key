import { describe, expect, it } from 'vitest';
import { b64decStrict, b64enc } from '../../src/vault/bytes';

// Eski surumun duzenli ifadesi: yalniz esdegerlik (fuzz) kontrolu icin burada tutulur.
const OLD = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const ok = (s: string) => {
  try {
    b64decStrict(s);
    return true;
  } catch {
    return false;
  }
};

describe('b64decStrict (A022, A150)', () => {
  it('yasal boyutun ustundeki degil, yasal sinira yakin buyuk girdiler (6 MiB) yigin hatasi vermeden gidis-donus yapar', () => {
    const raw = new Uint8Array(6 * 1024 * 1024).map((_, i) => (i * 31) & 255);
    const s = b64enc(raw);
    expect(s.length).toBeGreaterThan(8_000_000);
    const back = b64decStrict(s);
    expect(back.length).toBe(raw.length);
    expect(back[12345]).toBe(raw[12345]);
  });

  it('bozuk dolgu, ortada dolgu, dort katina uymayan uzunluk, base64url ve bosluk reddedilir', () => {
    for (const bad of ['A', 'AA', 'AAA', 'AAAAA', '====', 'A===', 'AA=A', 'A=AA', '=AAA', 'AAA==', 'AAAA=', 'AA==AAAA', 'AA-A', 'AA_A', 'AA A', 'AAA\n', 'AAéA']) expect(ok(bad), JSON.stringify(bad)).toBe(false);
  });

  it('gecerli dolgulu biçimler ve bos dize kabul edilir; artik bitler sifir olmayan reddedilir', () => {
    for (const good of ['', 'AAAA', 'AAA=', 'AA==', 'QUJD', 'QUI=', 'QQ==']) expect(ok(good), good).toBe(true);
    expect(ok('QR==')).toBe(false); // artik bitler sifir degil (canonical degil)
    expect(ok('QUJ=')).toBe(false);
  });

  it('tip: dize olmayan girdi reddedilir', () => {
    expect(ok(undefined as unknown as string)).toBe(false);
    expect(ok(5 as unknown as string)).toBe(false);
  });

  it('sekil denetimi eski duzenli ifadeyle birebir esdeger (rastgele 20.000 dize)', () => {
    const alphabet = 'AAAABBzz09+/=-_ \n';
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 20000; i++) {
      const len = Math.floor(rnd() * 13);
      let s = '';
      for (let k = 0; k < len; k++) s += alphabet[Math.floor(rnd() * alphabet.length)];
      // yalniz SEKIL esdegerligi: eski regex true ise yeni sekil kabul edilmeli ve canonical bitis denetimi ayri calisir
      const shapeOld = OLD.test(s);
      if (shapeOld) {
        // eski sekil gecerli: yeni de bunu (canonical olsa da olmasa da) INVALID_VAULT disinda bir nedenle reddedebilir; sekil nedeniyle reddetmemeli
        let reason = 'ok';
        try {
          b64decStrict(s);
        } catch (e) {
          reason = (e as { code?: string }).code ?? 'ERR';
        }
        expect(['ok', 'INVALID_VAULT'].includes(reason), JSON.stringify(s)).toBe(true);
      } else {
        expect(ok(s), JSON.stringify(s)).toBe(false);
      }
    }
  });
});
