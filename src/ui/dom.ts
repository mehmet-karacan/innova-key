/** Kullanici verisiyle innerHTML yok: yalniz createElement / textContent. */

type Attr = string | number | boolean | undefined | null | ((e: Event) => void);
export type Child = Node | string | null | false | undefined;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, Attr> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'value') (el as unknown as HTMLInputElement).value = String(v);
    else if (k === 'checked') (el as unknown as HTMLInputElement).checked = true;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children) if (c !== null && c !== false && c !== undefined) el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => root.querySelector(sel) as T;

export function clear(el: Element): void {
  el.replaceChildren();
}

let seq = 0;
export const uid = (p = 'f'): string => `${p}-${++seq}`;

/** Parola/anahtar icermeyen kisa durum mesaji (aria-live, polite). */
export function announce(msg: string, kind: 'status' | 'alert' = 'status'): void {
  const el = document.getElementById(kind === 'alert' ? 'alert-region' : 'status-region');
  if (!el) return;
  el.textContent = '';
  // Ayni metin tekrar duyurulabilsin diye bir sonraki turda yaz
  window.setTimeout(() => (el.textContent = msg), 30);
}

export interface DialogAction {
  label: string;
  kind?: 'primary' | 'danger' | 'secondary';
  /** false/hata => dialog acik kalir */
  onClick?: () => Promise<boolean | void> | boolean | void;
  /** Varsayilan odak (yikici eylemlerde Vazgec olmalidir) */
  initial?: boolean;
}

/**
 * Yerel <dialog> + showModal(): arka plan atiliz, odak tuzagi, Escape; kapaninca odak onceki ogeye doner.
 * Yikici dialoglarda varsayilan odak Vazgec dugmesidir; Enter onaylamaz.
 */
export function openDialog(opts: { title: string; body: Node; actions: DialogAction[]; onClose?: () => void }): { close: () => void; el: HTMLDialogElement } {
  const opener = document.activeElement as HTMLElement | null;
  const titleId = uid('dlg');
  const err = h('div', { role: 'alert', class: 'error', hidden: true });
  const buttons = opts.actions.map((a) => {
    const b = h('button', { type: 'button', class: a.kind === 'primary' ? 'primary' : a.kind === 'danger' ? 'danger' : '' }, a.label);
    b.addEventListener('click', async () => {
      try {
        const r = await a.onClick?.();
        if (r !== false) close();
      } catch (e) {
        err.hidden = false;
        err.textContent = e instanceof Error && e.message ? e.message : 'İşlem tamamlanamadı.';
      }
    });
    return b;
  });
  const dlg = h('dialog', { 'aria-labelledby': titleId }, h('h2', { id: titleId }, opts.title), opts.body, err, h('div', { class: 'actions' }, ...buttons));
  const close = () => {
    if (dlg.open) dlg.close();
  };
  dlg.addEventListener('close', () => {
    dlg.remove();
    opts.onClose?.();
    // odak geri doner; opener yeniden cizimle degistiyse ayni id'li yeni ogeye
    const back = opener && (document.contains(opener) ? opener : opener.id ? document.getElementById(opener.id) : null);
    back?.focus();
  });
  document.body.append(dlg);
  dlg.showModal();
  const initialIdx = Math.max(0, opts.actions.findIndex((a) => a.initial));
  const target = opts.actions.some((a) => a.initial) ? buttons[initialIdx] : (dlg.querySelector('input,select,textarea') as HTMLElement | null) ?? buttons[0];
  target?.focus();
  return { close, el: dlg };
}

/** Etiket + alan + ipucu + hata baglantisi (aria-describedby / aria-invalid). */
export function field(label: string, control: HTMLElement, opts: { hint?: string; id?: string } = {}): { wrap: HTMLElement; setError: (msg: string | null) => void } {
  const id = opts.id ?? uid('in');
  control.id = id;
  const lab = h('label', { for: id }, label);
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const hint = opts.hint ? h('div', { class: 'hint', id: hintId }, opts.hint) : null;
  const err = h('div', { class: 'error', id: errId, hidden: true });
  const describedBy = [hint ? hintId : '', errId].filter(Boolean).join(' ');
  control.setAttribute('aria-describedby', describedBy);
  const wrap = h('div', { class: 'field' }, lab, control, hint, err);
  return {
    wrap,
    setError(msg) {
      err.hidden = msg === null;
      err.textContent = msg ?? '';
      if (msg === null) control.removeAttribute('aria-invalid');
      else control.setAttribute('aria-invalid', 'true');
    },
  };
}
