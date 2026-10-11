import { describe, expect, it } from 'vitest';
import { readCapture } from '../../src/content/capture-dom';

/**
 * PROD-024 (scoped readCapture) regresiyon korumasi: yeni parola formunda (2 password alani: new + confirm)
 * 'good.length !== 1' kontrolu newPw dalindan SONRA kosulur; aksi halde CHANGE adayi olusan kod olu koddu (W07/A105).
 * DOM bagimli oldugu icin asgari stub ile sinanir; gorunurluk (isUsable) gercek DOM'da tarayici kabulunde sinanir.
 */

interface StubAttrs {
  type?: string;
  autocomplete?: string | null;
  name?: string;
  value?: string;
}

// scan.ts `instanceof HTMLInputElement` ve isUsable `window` globaline bagli; asgari ortam
class HTMLInputElementBase {}
(globalThis as Record<string, unknown>)['HTMLInputElement'] = HTMLInputElementBase;
(globalThis as Record<string, unknown>)['window'] = {
  getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
  innerWidth: 1920,
  innerHeight: 1080,
};

class StubInput extends HTMLInputElementBase {
  type: string;
  name: string;
  value: string;
  placeholder = '';
  id = '';
  inputMode = '';
  disabled = false;
  readOnly = false;
  isConnected = true;
  form: StubForm | null;
  private attrs: Record<string, string | null>;
  parentElement: StubInput | StubForm | null = null;

  constructor(attrs: StubAttrs = {}, form: StubForm | null = null) {
    super();
    this.type = attrs.type ?? 'text';
    this.name = attrs.name ?? '';
    this.value = attrs.value ?? '';
    this.form = form;
    this.attrs = { autocomplete: attrs.autocomplete ?? null, 'aria-label': null, placeholder: '' };
  }

  getAttribute(k: string): string | null {
    return this.attrs[k] ?? null;
  }
  hasAttribute(_k: string): boolean {
    return false;
  }
  closest(_sel: string): unknown {
    return null;
  }
  getBoundingClientRect(): { width: number; height: number; bottom: number; right: number; top: number; left: number } {
    return { width: 100, height: 30, bottom: 30, right: 100, top: 0, left: 0 };
  }
}

class StubForm {
  private children: StubInput[] = [];
  add(...i: StubInput[]): void {
    for (const x of i) {
      x.form = this;
      this.children.push(x);
    }
  }
  querySelectorAll(_sel: string): StubInput[] {
    return [...this.children];
  }
}

const US = (name = 'username'): StubInput => new StubInput({ type: 'text', name, autocomplete: 'username', value: 'ali' });
const CUR = (value = 'eski-parola'): StubInput => new StubInput({ type: 'password', name: 'password', autocomplete: 'current-password', value });
const NEW = (value = 'yeni-parola'): StubInput => new StubInput({ type: 'password', name: 'password', autocomplete: 'new-password', value });
const CONF = (value = 'yeni-parola'): StubInput => new StubInput({ type: 'password', name: 'confirm_password', autocomplete: 'new-password', value });

describe('readCapture scoped (submitter/form) dal — PROD-024 regresiyon', () => {
  it('yeni parola formu (new + confirm): degisen parola yakalanir, CHANGE adayi uretilir (A105)', () => {
    const f = new StubForm();
    f.add(US(), NEW('yeni-parola-11'), CONF('yeni-parola-11'));
    const c = readCapture(f as unknown as ParentNode, { form: f as unknown as HTMLFormElement, submitter: null });
    expect(c).toEqual({ kind: 'NEW', username: 'ali', password: 'yeni-parola-11' });
  });

  it('yeni parola formunda tekrar alani uyuşmuyorsa aday yok', () => {
    const f = new StubForm();
    f.add(US(), NEW('yeni-parola-11'), CONF('baska-deger'));
    expect(readCapture(f as unknown as ParentNode, { form: f as unknown as HTMLFormElement })).toBeNull();
  });

  it('yeni parola formunda alanlar bosken aday yok', () => {
    const f = new StubForm();
    f.add(US(), NEW(''), CONF(''));
    expect(readCapture(f as unknown as ParentNode, { form: f as unknown as HTMLFormElement })).toBeNull();
  });

  it('giris formu (tek current-password): LOGIN yakalanir', () => {
    const f = new StubForm();
    f.add(US(), CUR('giris-parola'));
    expect(readCapture(f as unknown as ParentNode, { form: f as unknown as HTMLFormElement })).toEqual({ kind: 'LOGIN', username: 'ali', password: 'giris-parola' });
  });

  it('formda parola alani yoksa aday yok (submitter baglamli form baska formin parolasini toplamaz)', () => {
    const f = new StubForm();
    f.add(US());
    expect(readCapture(f as unknown as ParentNode, { form: f as unknown as HTMLFormElement })).toBeNull();
  });

  it('scope verilmedigi zaman (root) iki current-password alani: eski/yeni tahmini yok', () => {
    const f = new StubForm();
    f.add(US(), CUR('a'), CUR('b'));
    expect(readCapture(f as unknown as ParentNode)).toBeNull();
  });

  it('scope verilmedigi zaman (root) new + confirm eslesirse NEW yakalanir', () => {
    const f = new StubForm();
    f.add(US(), NEW('b'), CONF('b'));
    expect(readCapture(f as unknown as ParentNode)).toEqual({ kind: 'NEW', username: 'ali', password: 'b' });
  });
});
