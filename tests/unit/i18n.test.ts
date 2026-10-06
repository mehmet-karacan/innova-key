import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EN, EN_PATTERNS } from '../../src/ui/i18n-en';
import { translate } from '../../src/ui/i18n';
import { detectLang, sanitizePrefs } from '../../src/ui/prefs';

const uiFiles = readdirSync('src/ui').filter((f) => f.endsWith('.ts') && !['i18n-en.ts', 'i18n.ts', 'prefs.ts'].includes(f)).map((f) => `src/ui/${f}`);

/** Arayuz kaynaginda gecen, buyuk harfle baslayan ve Turkce gorunen duz metinler (kod/kimlik/biçim dizeleri haric). */
function uiStrings(): Array<{ file: string; text: string }> {
  const out: Array<{ file: string; text: string }> = [];
  for (const file of uiFiles) {
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
      const code = line.replace(/\/\/.*$/, '');
      for (const m of code.matchAll(/(['`])((?:\\.|(?!\1).)*)\1/g)) {
        const text = m[2]!;
        if (text.includes('${')) continue; // degisken parcali metinler EN_PATTERNS ile ayrica sinanir
        if (!/^[A-ZÇĞİÖŞÜ]/.test(text.trim())) continue;
        if (/^[A-Z0-9_ .:\/#-]+$/.test(text.trim())) continue; // KOD_ADLARI, HTTP basliklari
        if (!/[a-zçğıöşü]/.test(text)) continue;
        if (/^M[\d.]/.test(text)) continue; // SVG yol verisi
        out.push({ file, text });
      }
    }
  }
  return out;
}
const IGNORE = new Set([
  'Authorization', 'Content-Type', 'Escape', 'Enter', 'ArrowDown', 'CapsLock', 'Caps', 'Unicode: ', 'ASCII: ', 'Türkçe', 'English', 'KdfCancelled', 'Site',
]);

describe('A109/A120 dil destegi: sozluk kapsami', () => {
  it('arayuzdeki her Turkce kaynak metnin Ingilizce karsiligi vardir', () => {
    const missing = uiStrings().filter(({ text }) => !IGNORE.has(text) && translate(text, 'en') === text && !/^(İnnova|Unicode|hash-wasm)/.test(text.trim()));
    expect(missing.map((m) => `${m.file}: ${m.text}`)).toEqual([]);
  });

  it('popup.html metinlerinin Ingilizce karsiligi vardir', () => {
    const html = readFileSync('src/ui/popup.html', 'utf8');
    const texts = [...html.matchAll(/>([^<>]*[A-Za-zÇĞİÖŞÜçğıöşü][^<>]*)</g)].map((m) => m[1]!.trim()).filter(Boolean);
    expect(texts.length).toBeGreaterThan(5);
    const missing = texts.filter((t) => !/^(İnnova)/.test(t) && translate(t, 'en') === t);
    expect(missing).toEqual([]);
  });

  it('sozluk anahtarlari budanmis ve degerler bos degildir; Ingilizce degerlerde Turkce-ozgu harf yoktur (marka adlari haric)', () => {
    for (const [k, v] of Object.entries(EN)) {
      expect(k, k).toBe(k.trim());
      expect(v.trim().length, k).toBeGreaterThan(0);
      const stripped = v.replace(/İnnova|Bilişim Çözümleri A\.Ş\.|Türkçe/g, '');
      expect(stripped, `${k} -> ${v}`).not.toMatch(/[çğışöüÇĞİŞÖÜ]/);
    }
  });

  it('etiket/dugme/baslik ceviri degerleri Title Case; cumleler cumle duzeni', () => {
    for (const k of ['Kullanıcı Adı', 'Kilidi Aç', 'Güvenlik ve Ayarlar', 'Yedekten Geri Yükle', 'Parola Üretici']) {
      const v = EN[k]!;
      const small = new Set(['and', 'of', 'to', 'a', 'in', 'the', 'for', 'from', 'with']);
      for (const word of v.split(' ')) if (!small.has(word)) expect(word[0], `${k} -> ${v}`).toBe(word[0]!.toUpperCase());
    }
  });

  it('kullanici verisi cevrilmez: translate="no" alt agaclari atlanir (DOM)', () => {
    // Birim ortaminda DOM yok; kural kaynakta sabitlenir
    const src = readFileSync('src/ui/i18n.ts', 'utf8');
    expect(src).toMatch(/closest\('\[translate="no"\]'\)/);
  });
});

describe('degisken parcali cumleler', () => {
  const cases: Array<[string, string]> = [
    ['Tema: Koyu', 'Theme: Dark'],
    ['3 / 12 kayıt', '3 / 12 entries'],
    ['1 / 1 kayıt', '1 / 1 entry'],
    ['Site: https://a.example.org', 'Site: https://a.example.org'],
    ['Site: https://a.example.org · bu sitede kullanıcı adı: ali', 'Site: https://a.example.org · username on this site: ali'],
    ['Sayfa: https://a.example.org/x', 'Page: https://a.example.org/x'],
    ['"Jira" kaydı kasadan silinecek.', '“Jira” will be deleted from the vault.'],
    ['Site 2 adresi', 'Site 2 address'],
    ['5 dk', '5 min'],
    ['15 dk (kurum politikası izin vermiyor)', '15 min (not allowed by organization policy)'],
    ['Kurum politikası en fazla 5 dk izin veriyor.', 'Organization policy allows at most 5 min.'],
    ['Uzunluk (16–128)', 'Length (16–128)'],
    ['Uzunluk 16 ile 128 arasında olmalı.', 'The length must be between 16 and 128.'],
    ['En az 15 karakter.', 'At least 15 characters.'],
    ['Ana parola en az 15 karakter olmalı (şu an 4).', 'The master password must be at least 15 characters (currently 4).'],
    ['Ana Parola (tekrar)', 'Master Password (repeat)'],
    ['Öneri yaklaşık 90 sn içinde silinir.', 'The suggestion will be deleted in about 90 sec.'],
    ['Tarayıcı izni: yok. Bu sitede gözlem ve doldurma yapılmaz. Doldurulmadı: kasa kilitli.', 'Browser permission: not granted. Nothing is observed or filled on this site. Not filled: the vault is locked.'],
    ['Jira — kullanıcı adı yok', 'Jira — no username'],
    ['Jira — ali (ortak kayıt: parola tüm bağlı sitelerde değişir)', 'Jira — ali (shared entry: the password changes on all linked sites)'],
  ];
  it.each(cases)('%s', (tr, en) => expect(translate(tr, 'en')).toBe(en));

  it('ceviri bastaki/sondaki boslugu korur; bilinmeyen metin ve Turkce mod degismez', () => {
    expect(translate('  Kaydet ', 'en')).toBe('  Save ');
    expect(translate('Bilinmeyen bir metin', 'en')).toBe('Bilinmeyen bir metin');
    expect(translate('Kaydet', 'tr')).toBe('Kaydet');
  });

  it('her kural gecerli bir duzenli ifadedir', () => {
    expect(EN_PATTERNS.length).toBeGreaterThan(20);
    for (const [re] of EN_PATTERNS) expect(re).toBeInstanceOf(RegExp);
  });
});

describe('dil ve tema tercihleri', () => {
  it('tarayici dili Turkce ise tr, diger her durumda en', () => {
    expect(detectLang({ language: 'tr-TR' })).toBe('tr');
    expect(detectLang({ language: 'TR' })).toBe('tr');
    expect(detectLang({ language: 'en-US' })).toBe('en');
    expect(detectLang({ language: 'de-DE' })).toBe('en');
  });

  it('bozuk veya yabanci tercih guvenli varsayilana duser', () => {
    expect(sanitizePrefs(undefined, 'tr')).toEqual({ lang: 'tr', theme: 'system' });
    expect(sanitizePrefs({ lang: 'de', theme: 'pink' }, 'en')).toEqual({ lang: 'en', theme: 'system' });
    expect(sanitizePrefs({ lang: 'en', theme: 'dark', extra: 'x' }, 'tr')).toEqual({ lang: 'en', theme: 'dark' });
    expect(sanitizePrefs('metin', 'tr')).toEqual({ lang: 'tr', theme: 'system' });
  });

  it('tercih alani yalniz dil ve tema icerir (parola/anahtar/kasa verisi yok)', () => {
    const src = readFileSync('src/ui/prefs.ts', 'utf8');
    expect(src).not.toMatch(/master|kek|password|dek/i);
    expect(src).toMatch(/chrome\.storage\.local/);
  });
});
