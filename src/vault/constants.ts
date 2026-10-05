export const MAGIC = 'INNVLT01';
export const FORMAT_VERSION = 1;
export const MASTER_ENCODING = 'utf8-nfc-v1';

/** §7.2: tek gecerli KDF profili. Dosyadan okunan deger bununla birebir esit olmali. */
export const KDF_PROFILE = {
  name: 'argon2id',
  version: 19,
  memoryKiB: 65536,
  iterations: 3,
  parallelism: 4,
  outputBytes: 32,
} as const;

export const CIPHER = { name: 'AES-256-GCM', tagBits: 128 } as const;

export const SIZES = { salt: 16, iv: 12, dek: 32, tag: 16, wrappedKey: 48 } as const;

export const LIMITS = {
  fileBytes: 8 * 1024 * 1024,
  payloadBytes: 4 * 1024 * 1024,
  entries: 5000,
  titleBytes: 256,
  usernameBytes: 1024,
  passwordBytes: 8192,
  notesBytes: 16384,
  tags: 16,
  tagBytes: 64,
  scopes: 32,
  masterMinCodePoints: 15,
  masterMaxBytes: 1024,
  deviceStateBytes: 1024 * 1024,
  deviceTrusts: 5000,
} as const;

export const UINT32_MAX = 0xffffffff;
