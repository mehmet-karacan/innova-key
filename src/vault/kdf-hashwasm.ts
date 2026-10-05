import { argon2id } from 'hash-wasm';
import { KDF_PROFILE } from './constants';
import type { Kdf } from './crypto';

/**
 * Sabit profilli Argon2id (RFC 9106 bellek kisitli onerisi, §7.2). Parametre disaridan gelmez;
 * bellek/iterasyon sessizce dusurulmez. memorySize birimi KiB'dir.
 */
export const hashWasmKdf: Kdf = {
  async derive(masterNfc, salt) {
    return argon2id({
      password: masterNfc,
      salt,
      memorySize: KDF_PROFILE.memoryKiB,
      iterations: KDF_PROFILE.iterations,
      parallelism: KDF_PROFILE.parallelism,
      hashLength: KDF_PROFILE.outputBytes,
      outputType: 'binary',
    });
  },
};
