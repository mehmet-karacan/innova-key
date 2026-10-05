import type { EntryDetail, EntryInput, EntrySummary } from '../core/entries';
import { send } from './unlock';

/** Core ile konusma. Yetki core'dadir; UI yalniz sonuc kodlarini gosterir. */
export type Reply<T = unknown> = { ok: boolean; code?: string; errors?: Array<{ field: string; code: string }> } & T;

const call = <T>(type: string, payload?: Record<string, unknown>) => send(type, payload) as unknown as Promise<Reply<T>>;
const opId = () => crypto.randomUUID();

export interface PolicyInfo {
  status: string;
  errors: string[];
  blocked: boolean;
  policy: {
    disabled: boolean; allowAutoFill: boolean; allowExternalSites: boolean; allowEncryptedExport: boolean; allowClipboardCopy: boolean;
    maxUnlockedSeconds: number; idleLockSeconds: number; blockedOriginCount: number; approvedOriginCount: number;
  };
  clipboardPermission: boolean;
}
export interface SettingsInfo {
  user: { idleSeconds?: number; absoluteSeconds?: number };
  effective: { idleSeconds: number; absoluteSeconds: number };
  defaults: { idleSeconds: number; absoluteSeconds: number };
  minimums: { idleSeconds: number; absoluteSeconds: number };
  policyLimits: { idleSeconds?: number; absoluteSeconds?: number };
  autoFillEnabled?: boolean;
}
export interface TrustRow { origin: string; entryId: string; title: string | null; source: string; stale: boolean }

export const api = {
  vaultState: () => call<{ state: string; epochId?: string; policyStatus?: string; disabled?: boolean; errors?: string[] }>('UI_VAULT_STATE'),
  policy: () => call<PolicyInfo>('UI_POLICY_INFO'),
  lock: () => call('UI_LOCK'),
  touch: (epochId: string) => call('UI_TOUCH', { epochId }),
  list: () => call<{ entries: EntrySummary[]; revision: number }>('UI_ENTRY_LIST'),
  get: (id: string) => call<{ entry: EntryDetail }>('UI_ENTRY_GET', { id }),
  save: (entry: EntryInput, id = opId()) => call<{ id: string; created: boolean }>('UI_ENTRY_SAVE', { opId: id, entry }),
  remove: (id: string) => call('UI_ENTRY_DELETE', { id, opId: opId() }),
  reveal: (id: string) => call<{ password: string }>('UI_ENTRY_REVEAL', { id }),
  copy: (id: string) => call<{ password: string }>('UI_ENTRY_COPY', { id }),
  settings: () => call<SettingsInfo>('UI_SETTINGS_GET'),
  setSettings: (p: { idleSeconds?: number; absoluteSeconds?: number; autoFillEnabled?: boolean }) => call('UI_SETTINGS_SET', p),
  trusts: () => call<{ deviceStatus: string; trusts: TrustRow[] }>('UI_TRUST_LIST'),
  removeTrust: (origin: string, entryId: string) => call('UI_TRUST_REMOVE', { origin, entryId }),
  resetTrust: () => call('UI_RESET_TRUST'),
  setupBegin: () => call<{ attemptId: string; salt: string }>('UI_SETUP_BEGIN'),
  setupComplete: (attemptId: string, kek: string) => call<{ epochId: string }>('UI_SETUP_COMPLETE', { attemptId, kek }),
};

/** Sabit hata kodlari -> kullaniciya anlasilir Turkce aciklama (icerik veya parola gostermez). */
export const MESSAGES: Record<string, string> = {
  LOCKED: 'Kasa kilitli. Önce kilidi açın.',
  FRESH_AUTH_REQUIRED: 'Bu işlem için ana parolanızı yeniden girmeniz gerekiyor.',
  POLICY_BLOCKED: 'Kurum politikası bu işleme izin vermiyor.',
  NO_CLIPBOARD_PERMISSION: 'Panoya yazma izni verilmemiş.',
  CONFLICT: 'Bu kayıt başka bir yerde değişti. Listeyi yenileyip tekrar deneyin.',
  NOT_FOUND: 'Kayıt bulunamadı (başka bir yerde silinmiş olabilir).',
  QUOTA: 'Tarayıcı depolama alanı dolu; kasa değiştirilmedi. Kayıt boyutunu azaltın veya yer açın.',
  TOO_LARGE: 'Kasa boyut sınırına ulaştı; kayıt eklenemedi.',
  LIMIT: 'Kasa kayıt sınırına ulaştı.',
  INVALID_VAULT: 'Kasa verisi okunamadı. Hiçbir şey değiştirilmedi.',
  AUTH_FAILED: 'Ana parola yanlış veya dosya bozuk.',
  STALE_ATTEMPT: 'İşlem iptal edildi veya süresi doldu. Tekrar deneyin.',
  STALE_EPOCH: 'Oturum yenilendi. Tekrar deneyin.',
  NO_VAULT: 'Henüz kasa oluşturulmamış.',
  BOOTSTRAP_FAILED: 'Tarayıcı güvenlik ayarı uygulanamadı; kasa kapalı tutuluyor.',
  INVALID_MESSAGE: 'İstek doğrulanamadı.',
  INTERNAL: 'Beklenmeyen bir hata oluştu. Hiçbir şey değiştirilmedi.',
};
export const msg = (code: string | undefined): string => MESSAGES[code ?? 'INTERNAL'] ?? MESSAGES['INTERNAL']!;

export const FIELD_MESSAGES: Record<string, string> = {
  REQUIRED: 'Bu alan zorunlu.',
  TOO_LONG: 'Değer çok uzun.',
  TOO_MANY: 'Çok fazla öğe girildi.',
  INVALID: 'Geçersiz değer.',
  UNSUPPORTED_HOST: 'IP, localhost veya iç ağ adı desteklenmez; tam alan adı yazın.',
};
