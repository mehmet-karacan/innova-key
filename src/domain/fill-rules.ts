import { normalizeUrl, type NormalizeOptions } from './url';

/** §10.1: frame zinciri ve form hedefi kurallari. Saf mantik; chrome API'si adaptorde. */

export interface FrameInfo {
  frameId: number;
  parentFrameId: number;
  url: string;
  documentId?: string | undefined;
  documentLifecycle?: string | undefined;
}

export type ChainCode =
  | 'FRAME_UNKNOWN' // gonderen frame tarayici listesinde yok
  | 'NO_DOCUMENT' // belge kimligi eksik veya gonderenle uyusmuyor (gezinme yarisi)
  | 'INACTIVE' // prerender / cache / pending-deletion
  | 'OPAQUE' // about:blank, srcdoc, data:, blob:, bos adres
  | 'UNSUPPORTED' // http, IP, localhost, userinfo...
  | 'FOREIGN_ANCESTOR'; // zincirde farkli origin

export type ChainResult =
  | { ok: true; origin: string; depth: number }
  | { ok: false; code: ChainCode };

const OPAQUE_PROTOCOLS = new Set(['about:', 'data:', 'blob:', 'javascript:', 'file:', 'filesystem:']);

function originOf(url: string, norm: NormalizeOptions): { origin: string } | { code: 'OPAQUE' | 'UNSUPPORTED' } {
  if (typeof url !== 'string' || url === '') return { code: 'OPAQUE' };
  try {
    if (OPAQUE_PROTOCOLS.has(new URL(url).protocol)) return { code: 'OPAQUE' };
  } catch {
    return { code: 'OPAQUE' };
  }
  const n = normalizeUrl(url, norm);
  return n.ok ? { origin: n.url.origin } : { code: 'UNSUPPORTED' };
}

/**
 * Gonderen frame ve TUM ata zincirinin ayni exact origin'de, aktif ve belge kimlikli oldugunu dogrular.
 * Yalniz parent ile child'a bakmak yetmez: araya giren yabanci ata (A083), opaque/srcdoc (A084), eksik belge bilgisi reddedilir.
 */
export function validateFrameChain(
  frames: readonly FrameInfo[],
  senderFrameId: number,
  senderDocumentId: string | undefined,
  norm: NormalizeOptions = {},
): ChainResult {
  const byId = new Map(frames.map((f) => [f.frameId, f] as const));
  const me = byId.get(senderFrameId);
  if (!me) return { ok: false, code: 'FRAME_UNKNOWN' };
  if (!senderDocumentId || !me.documentId || me.documentId !== senderDocumentId) return { ok: false, code: 'NO_DOCUMENT' };

  const mine = originOf(me.url, norm);
  if ('code' in mine) return { ok: false, code: mine.code };

  let cur: FrameInfo = me;
  let depth = 0;
  const seen = new Set<number>();
  for (;;) {
    if (seen.has(cur.frameId) || depth > 32) return { ok: false, code: 'FRAME_UNKNOWN' }; // dongu / asiri derinlik
    seen.add(cur.frameId);
    if (!cur.documentId) return { ok: false, code: 'NO_DOCUMENT' };
    if (cur.documentLifecycle !== undefined && cur.documentLifecycle !== 'active') return { ok: false, code: 'INACTIVE' };
    const o = originOf(cur.url, norm);
    if ('code' in o) return { ok: false, code: o.code };
    if (o.origin !== mine.origin) return { ok: false, code: 'FOREIGN_ANCESTOR' };
    if (cur.parentFrameId === -1) return { ok: true, origin: mine.origin, depth };
    const parent = byId.get(cur.parentFrameId);
    if (!parent) return { ok: false, code: 'FRAME_UNKNOWN' }; // zincir tamamlanamadi
    cur = parent;
    depth++;
  }
}

/**
 * Form action / formaction: bos (ayni belge) kabul; aksi halde belge adresine gore cozulup HTTPS ve AYNI origin olmali.
 * Yabanci origin, HTTP, javascript:, data: reddedilir (A087). JS'nin gelecekte nereye istek gonderecegi bununla kanitlanamaz.
 */
export function formActionAllowed(action: string | null | undefined, documentUrl: string, norm: NormalizeOptions = {}): boolean {
  if (action === null || action === undefined || action === '') return true;
  const doc = normalizeUrl(documentUrl, norm);
  if (!doc.ok) return false;
  let abs: URL;
  try {
    abs = new URL(action, documentUrl);
  } catch {
    return false;
  }
  if (abs.protocol !== 'https:' || abs.username || abs.password) return false;
  return abs.origin === doc.url.origin;
}
