export type VaultErrorCode =
  | 'INVALID_VAULT'
  | 'UNSUPPORTED_FORMAT'
  | 'UNSUPPORTED_SCHEMA'
  | 'AUTH_FAILED'
  | 'VAULT_CORRUPT'
  | 'CONFLICT'
  | 'QUOTA'
  | 'TOO_LARGE'
  | 'LIMIT'
  | 'INVALID_INPUT'
  | 'LOCKED'
  | 'NO_VAULT'
  | 'NOT_FOUND'
  | 'KDF_FAILED';

/** Mesaj yalniz sabit kod; parola, kayit veya anahtar icermez. */
export class VaultError extends Error {
  readonly code: VaultErrorCode;
  constructor(code: VaultErrorCode) {
    super(code);
    this.name = 'VaultError';
    this.code = code;
  }
}
