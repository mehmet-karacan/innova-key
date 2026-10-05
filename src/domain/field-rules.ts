/** §10.2: alan siniflandirma kurallari (DOM'dan bagimsiz, saf). Icerik betigi bunlari DOM ozniteliklerine uygular. */

export type AutocompleteKind = 'username' | 'current-password' | 'new-password' | 'one-time-code' | 'payment' | 'other' | null;

/** autocomplete belirteclerini degerlendirir ("section-x username webauthn" gibi). */
export function autocompleteKind(value: string | null | undefined): AutocompleteKind {
  if (value === null || value === undefined) return null;
  const tokens = value.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return null;
  if (tokens.includes('off')) return 'other';
  if (tokens.includes('new-password')) return 'new-password';
  if (tokens.includes('one-time-code')) return 'one-time-code';
  if (tokens.some((t) => t.startsWith('cc-'))) return 'payment';
  if (tokens.includes('current-password')) return 'current-password';
  if (tokens.includes('username') || tokens.includes('email')) return 'username';
  return 'other';
}

export interface FieldHints {
  type?: string | null;
  name?: string | null;
  id?: string | null;
  placeholder?: string | null;
  ariaLabel?: string | null;
  inputMode?: string | null;
  autocomplete?: string | null;
  maxLength?: number | null;
}

const NB = '(?<![a-z0-9])'; // sozcuk siniri: '_' ve '-' ayrac sayilir (confirm_password, user_otp)
const NA = '(?![a-z0-9])';
const re = (src: string) => new RegExp(src.replaceAll('<<', NB).replaceAll('>>', NA), 'i');
const OTP = re('<<(otp|totp|2fa|mfa|one[-_ ]?time|verification|dogrulama|doğrulama|sms|pin|passcode|token|kod>>)');
const CARD = re('<<(cvv|cvc|cvv2|card|kart|iban|expir|exp[-_ ]?date|security[-_ ]?code|guvenlik[-_ ]?kodu)');
const SEARCH = re('<<(search|arama|ara>>|query|q>>)');
const CONFIRM = re('<<(confirm|repeat|retype|again|tekrar|dogrula|doğrula)>>');
const NEWPW = re('<<(new[-_ ]?pass|yeni[-_ ]?(parola|sifre|şifre)|create[-_ ]?pass)');

const text = (h: FieldHints) => [h.name, h.id, h.placeholder, h.ariaLabel].filter(Boolean).join(' ');

/**
 * Mevcut parolayla DOLDURULMAMASI gereken alan nedenini dondurur; null => aday olabilir.
 * (OTP, yeni parola, tekrar/dogrulama, odeme, arama.)
 */
export function disqualifier(h: FieldHints): 'OTP' | 'NEW_PASSWORD' | 'CONFIRM' | 'PAYMENT' | 'SEARCH' | null {
  const ac = autocompleteKind(h.autocomplete);
  if (ac === 'one-time-code') return 'OTP';
  if (ac === 'new-password') return 'NEW_PASSWORD';
  if (ac === 'payment') return 'PAYMENT';
  const t = text(h);
  if (h.type === 'search' || SEARCH.test(t) && ac !== 'username') return 'SEARCH';
  if (CARD.test(t)) return 'PAYMENT';
  if (OTP.test(t) || h.inputMode === 'numeric' && typeof h.maxLength === 'number' && h.maxLength > 0 && h.maxLength <= 8 && h.type !== 'password') return 'OTP';
  if (NEWPW.test(t)) return 'NEW_PASSWORD';
  if (CONFIRM.test(t)) return 'CONFIRM';
  return null;
}
