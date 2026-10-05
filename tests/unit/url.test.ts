import { describe, expect, it } from 'vitest';
import { displayHost, isCorporateHost, normalizeUrl, type NormalizeOptions, permissionPatternFor, punycodeDecode } from '../../src/domain/url';

const T = { allowTestHosts: true };
const corp = (u: string, opts: NormalizeOptions = T) => {
  const n = normalizeUrl(u, opts);
  return n.ok && isCorporateHost(n.url.host, n.url.port);
};
const reason = (u: string, opts: NormalizeOptions = T) => {
  const n = normalizeUrl(u, opts);
  return n.ok ? 'OK' : n.reason;
};

describe('A057/A058 kurumsal kesif ve sahte suffix', () => {
  it.each([
    'https://innova.com.tr/', 'https://jira.innova.com.tr/', 'https://a.b.c.innova.com.tr/yol?x=1#y',
    'https://JENKINS.Innova.COM.TR/', 'https://jira.innova.com.tr:443/',
  ])('kurumsal: %s', (u) => expect(corp(u)).toBe(true));

  it.each([
    'https://evilinnova.com.tr/', 'https://innova.com.tr.evil.test/', 'https://notinnova.com.tr/', 'https://xinnova.com.tr/',
    'https://innova.com.tr.evil.com/', 'https://innova-com-tr.evil.test/', 'https://innova.com/', 'https://innova.com.tr.tr/',
    'https://innovacom.tr/', 'https://innova.com.tr-evil.test/',
  ])('sahte suffix kurumsal degil: %s', (u) => expect(corp(u)).toBe(false));
});

describe('A059 URL aldatmacalari', () => {
  it('userinfo reddedilir (kayit olarak da)', () => {
    for (const u of ['https://innova.com.tr@evil.test/', 'https://user:pass@jira.innova.com.tr/', 'https://a@innova.com.tr/', 'https://:x@innova.com.tr/']) {
      expect(reason(u), u).toBe('USERINFO');
    }
  });

  it('query, fragment ve path icindeki innova metni eslesme yaratmaz', () => {
    for (const u of ['https://evil.test/?u=innova.com.tr', 'https://evil.test/#innova.com.tr', 'https://evil.test/innova.com.tr/',
      'https://evil.test/?redirect=https://jira.innova.com.tr', 'https://evil.test/jira.innova.com.tr']) {
      expect(corp(u), u).toBe(false);
    }
  });

  it('ters egik cizgi / kodlanmis tuzaklari parser tarafindan cozulur; host gercek hedeftir', () => {
    const a = normalizeUrl('https://evil.test\\@innova.com.tr/', T);
    expect(a.ok && a.url.host).toBe('evil.test'); // \ -> / ; sonrasi path
    const b = normalizeUrl('https://evil.test%2f@innova.com.tr/', T);
    expect(b.ok).toBe(false); // userinfo ya da gecersiz: asla innova.com.tr sayilmaz
    expect(corp('https://evil.test\\@innova.com.tr/')).toBe(false);
    const c = normalizeUrl('https://innova.com.tr%2eevil.test/', T);
    expect(c.ok && corp('https://innova.com.tr%2eevil.test/')).toBe(false);
  });
});

describe('A060 HTTPS zorunlu / A075 destek disi origin', () => {
  it.each([
    ['http://innova.com.tr/', 'NOT_HTTPS'], ['data:text/html,<p>x</p>', 'NOT_HTTPS'], ['blob:https://innova.com.tr/uuid', 'NOT_HTTPS'],
    ['file:///C:/x.html', 'NOT_HTTPS'], ['about:blank', 'NOT_HTTPS'], ['javascript:alert(1)', 'NOT_HTTPS'],
    ['chrome-extension://abcdefghijklmnopabcdefghijklmnop/vault.html', 'NOT_HTTPS'], ['ftp://innova.com.tr/', 'NOT_HTTPS'],
    ['wss://innova.com.tr/', 'NOT_HTTPS'],
  ])('%s -> %s', (u, r) => expect(reason(u)).toBe(r));

  it.each([
    'https://localhost/', 'https://app.localhost/', 'https://127.0.0.1/', 'https://[::1]/', 'https://10.0.0.5/', 'https://2130706433/',
    'https://0x7f.1/', 'https://192.168.1.10:8443/', 'https://intranet/', 'https://tek/',
  ])('IP / localhost / tek etiket uretimde reddedilir: %s', (u) => expect(reason(u)).toBe('UNSUPPORTED_HOST'));

  it('.test hostlari yalniz test yapilandirmasinda kabul edilir', () => {
    expect(reason('https://ornek.test/', {})).toBe('UNSUPPORTED_HOST');
    expect(reason('https://ornek.test/', T)).toBe('OK');
  });

  it('host karakter kumesi: joker, alt cizgi, bosluk ve kontrol karakterleri reddedilir', () => {
    for (const u of ['https://*.example.com/', 'https://a*.example.com/', 'https://exa_mple.com/', 'https://-bad.example.com/', 'https://bad-.example.com/', 'https://a..example.com/']) {
      expect(['UNSUPPORTED_HOST', 'INVALID_URL', 'TRAILING_DOT', 'EMPTY_HOST'], u).toContain(reason(u));
    }
  });

  it('gecersiz girdiler', () => {
    for (const bad of ['', 'not a url', '//innova.com.tr', 'https://', null, undefined, 42, {}, 'x'.repeat(5000)]) {
      expect(['INVALID_URL', 'EMPTY_HOST', 'NOT_HTTPS']).toContain(reason(bad as never));
    }
  });
});

describe('A061 port siniri', () => {
  it('443 varsayilan; baska port ayri origin ve kurumsal kesif yetkilendirmez', () => {
    const a = normalizeUrl('https://jira.innova.com.tr:443/');
    const b = normalizeUrl('https://jira.innova.com.tr:8443/');
    const c = normalizeUrl('https://jira.innova.com.tr/');
    expect(a.ok && b.ok && c.ok).toBe(true);
    if (a.ok && b.ok && c.ok) {
      expect(a.url.origin).toBe(c.url.origin);
      expect(b.url.origin).not.toBe(c.url.origin);
      expect(b.url.port).toBe('8443');
      expect(isCorporateHost(b.url.host, b.url.port)).toBe(false);
    }
  });
});

describe('A063/A064 IDN, punycode, locale, trailing dot', () => {
  it('ASCII kucuk harf; Turkce locale hatasi yok', () => {
    const n = normalizeUrl('https://JIRA.INNOVA.COM.TR/');
    expect(n.ok && n.url.host).toBe('jira.innova.com.tr'); // I -> i (locale: tr olsaydi dotless i olurdu)
  });

  it.each([
    ['https://\u0130nnova.com.tr/', 'buyuk noktali I'], ['https://\u0131nnova.com.tr/', 'noktasiz i'],
    ['https://\u0456nnova.com.tr/', 'Kiril i'], ['https://innov\u0430.com.tr/', 'Kiril a'], ['https://\u0131nnova.com.tr.evil.test/', 'noktasiz i + sahte suffix'],
  ])('lookalike farkli origin kalir ve kurumsal degil: %s (%s)', (u) => {
    const n = normalizeUrl(u, T);
    expect(n.ok).toBe(true);
    if (n.ok) {
      expect(n.url.host.startsWith('xn--') || n.url.host.includes('.xn--') || /^[\x00-\x7f]+$/.test(n.url.host)).toBe(true);
      expect(isCorporateHost(n.url.host, n.url.port)).toBe(false);
      const d = displayHost(n.url.host);
      expect(d.isIdn).toBe(true);
      expect(d.ascii).toBe(n.url.host);
      expect(d.unicode).not.toBe(d.ascii); // arayuzde Unicode + ASCII birlikte gosterilir
    }
  });

  it('karisik betik (Latin+Kiril) isaretlenir', () => {
    const n = normalizeUrl('https://\u0456nnova.com.tr/', T);
    expect(n.ok && displayHost(n.url.host).mixedScript).toBe(true);
  });

  it('tam genislikli karakterler parser tarafindan ASCII hosta indirgenir (tarayici da ayni hosta gider)', () => {
    const n = normalizeUrl('https://\uff49\uff4e\uff4e\uff4f\uff56\uff41.com.tr/', T);
    expect(n.ok && n.url.host).toBe('innova.com.tr');
  });

  it('punycode cozme RFC ornekleri', () => {
    expect(punycodeDecode('mnchen-3ya')).toBe('m\u00fcnchen');
    expect(punycodeDecode('bcher-kva')).toBe('b\u00fccher');
    expect(punycodeDecode('n3h')).toBe('\u2603');
    expect(punycodeDecode('!!')).toBeNull();
    expect(punycodeDecode('99999999999999')).toBeNull();
  });

  it('sondaki nokta sessizce duzeltilmez', () => {
    expect(reason('https://innova.com.tr./')).toBe('TRAILING_DOT');
    expect(reason('https://jira.innova.com.tr.:443/')).toBe('TRAILING_DOT');
  });
});

describe('A072 en az host grant deseni', () => {
  it('tam host deseni uretir; genis kume (https://*/*) asla', () => {
    expect(permissionPatternFor('https://app.example.com/giris?x=1', T)).toBe('https://app.example.com/*');
    expect(permissionPatternFor('https://app.example.com:8443/', T)).toBe('https://app.example.com/*'); // port izin desenine girmez
    for (const p of ['https://app.example.com/', 'https://x.innova.com.tr/']) expect(permissionPatternFor(p, T)).not.toMatch(/\*\/\*$|\/\*\./);
    expect(permissionPatternFor('http://app.example.com/', T)).toBeNull();
    expect(permissionPatternFor('https://127.0.0.1/', T)).toBeNull();
    expect(permissionPatternFor('https://*.example.com/', T)).toBeNull();
  });
});
