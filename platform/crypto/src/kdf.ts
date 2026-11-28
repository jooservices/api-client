import * as crypto from 'node:crypto';
import { CryptoError } from './errors.js';

export type KdfParams =
  | {
      readonly algorithm: 'argon2id';
      readonly salt: string;
      readonly memoryKiB: number;
      readonly passes: number;
      readonly parallelism: number;
    }
  | { readonly algorithm: 'scrypt'; readonly salt: string; readonly n: number; readonly r: number; readonly p: number };

const KEY_BYTES = 32;

/**
 * Parameters for a new wrap: scrypt, which every runtime of the product has. Electron's crypto (BoringSSL) exposes
 * `argon2Sync` but throws "Argon2 algorithm not supported", and the desktop app and the CLI share one database, so
 * Argon2id is used only when asked for (ADR-007).
 */
export function defaultParams(salt: Uint8Array = crypto.randomBytes(16), preferArgon2 = false): KdfParams {
  const encoded = Buffer.from(salt).toString('base64');
  return preferArgon2
    ? { algorithm: 'argon2id', salt: encoded, memoryKiB: 65536, passes: 32, parallelism: 4 }
    : { algorithm: 'scrypt', salt: encoded, n: 262144, r: 8, p: 1 };
}

/** Derives a 256-bit key-encryption key from a password with the stored parameters. */
export function deriveKey(password: string, params: KdfParams): Buffer {
  const salt = Buffer.from(params.salt, 'base64');
  switch (params.algorithm) {
    case 'argon2id':
      return Buffer.from(
        crypto.argon2Sync('argon2id', {
          message: password,
          nonce: salt,
          memory: params.memoryKiB,
          passes: params.passes,
          parallelism: params.parallelism,
          tagLength: KEY_BYTES,
        }),
      );
    case 'scrypt':
      return crypto.scryptSync(password, salt, KEY_BYTES, {
        N: params.n,
        r: params.r,
        p: params.p,
        maxmem: 256 * params.n * params.r,
      });
    default:
      throw new CryptoError('UNSUPPORTED_KDF', 'The key derivation algorithm is not supported.');
  }
}
