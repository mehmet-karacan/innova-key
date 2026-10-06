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

// ---------- simgeler ve bayraklar (satir ici SVG; stil ozelligi yok, yalniz sunum ozellikleri) ----------
const SVG_NS = 'http://www.w3.org/2000/svg';
type SvgSpec = [string, Record<string, string>];

function svg(viewBox: string, cls: string, children: SvgSpec[], label?: string): SVGSVGElement {
  const el = document.createElementNS(SVG_NS, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('class', cls);
  if (label) { el.setAttribute('role', 'img'); el.setAttribute('aria-label', label); } else el.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of children) {
    const c = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) c.setAttribute(k, v);
    el.append(c);
  }
  return el;
}

const ICONS: Record<string, SvgSpec[]> = {
  key: [['circle', { cx: '8', cy: '15', r: '4' }], ['path', { d: 'M11 12l9-9M16 7l3 3M14 9l2 2' }]],
  spark: [['path', { d: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z' }], ['path', { d: 'M19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z' }]],
  sliders: [['path', { d: 'M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1' }], ['circle', { cx: '15', cy: '6', r: '2' }], ['circle', { cx: '9', cy: '12', r: '2' }], ['circle', { cx: '17', cy: '18', r: '2' }]],
  info: [['circle', { cx: '12', cy: '12', r: '9' }], ['path', { d: 'M12 8h.01M11 12h1v5h1' }]],
  lock: [['rect', { x: '5', y: '11', width: '14', height: '9', rx: '2' }], ['path', { d: 'M8 11V8a4 4 0 0 1 8 0v3' }]],
  search: [['circle', { cx: '11', cy: '11', r: '6' }], ['path', { d: 'M16 16l4 4' }]],
  chevron: [['path', { d: 'M6 9l6 6 6-6' }]],
  sun: [['circle', { cx: '12', cy: '12', r: '4' }], ['path', { d: 'M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5' }]],
  moon: [['path', { d: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z' }]],
  monitor: [['rect', { x: '3', y: '4', width: '18', height: '12', rx: '2' }], ['path', { d: 'M8 20h8M12 16v4' }]],
  plus: [['path', { d: 'M12 5v14M5 12h14' }]],
  shield: [['path', { d: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z' }]],
};

/** Sade cizgi simgesi (erisilebilirlik icin dekoratif: aria-hidden). */
export function icon(name: keyof typeof ICONS | string): SVGSVGElement {
  return svg('0 0 24 24', 'icon', (ICONS[name] ?? []).map(([t, a]) => [t, { ...a, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }] as SvgSpec));
}

function star(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i;
    const rad = i % 2 === 0 ? r : r * 0.4;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

/** Dil bayragi (TR, EN/Birlesik Krallik) — satir ici SVG, yazi tipi veya emoji destegine bagli degildir. */
export function flag(code: 'tr' | 'en'): SVGSVGElement {
  if (code === 'tr') {
    return svg('0 0 24 16', 'flag', [
      ['rect', { width: '24', height: '16', rx: '2', fill: '#e30a17' }],
      ['circle', { cx: '9', cy: '8', r: '4', fill: '#ffffff' }],
      ['circle', { cx: '10.2', cy: '8', r: '3.2', fill: '#e30a17' }],
      ['polygon', { points: star(13.6, 8, 2.1), fill: '#ffffff' }],
    ]);
  }
  return svg('0 0 24 16', 'flag', [
    ['rect', { width: '24', height: '16', rx: '2', fill: '#012169' }],
    ['path', { d: 'M0 0L24 16M24 0L0 16', stroke: '#ffffff', 'stroke-width': '3' }],
    ['path', { d: 'M0 0L24 16M24 0L0 16', stroke: '#c8102e', 'stroke-width': '1.1' }],
    ['rect', { x: '10', width: '4', height: '16', fill: '#ffffff' }],
    ['rect', { y: '6', width: '24', height: '4', fill: '#ffffff' }],
    ['rect', { x: '10.8', width: '2.4', height: '16', fill: '#c8102e' }],
    ['rect', { y: '6.8', width: '24', height: '2.4', fill: '#c8102e' }],
  ]);
}
