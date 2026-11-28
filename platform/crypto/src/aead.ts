import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { CryptoError } from './errors.js';

const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;

export interface Sealed {
  readonly nonce: Buffer;
  readonly tag: Buffer;
  readonly ciphertext: Buffer;
}

function requireKey(key: Uint8Array): void {
  if (key.length !== KEY_BYTES) throw new CryptoError('INVALID_KEY', `A ${String(KEY_BYTES * 8)}-bit key is required.`);
}

/** AES-256-GCM encryption; the associated data is authenticated but not stored. */
export function seal(
  key: Uint8Array,
  plaintext: Uint8Array,
  associatedData: Uint8Array,
  nonce: Uint8Array = randomBytes(NONCE_BYTES),
): Sealed {
  requireKey(key);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(associatedData);
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return { nonce: Buffer.from(nonce), tag: cipher.getAuthTag(), ciphertext };
}

/** Decrypts and authenticates; any change of key, nonce, tag, data or associated data fails. */
export function open(key: Uint8Array, sealed: Sealed, associatedData: Uint8Array): Buffer {
  requireKey(key);
  if (sealed.nonce.length !== NONCE_BYTES || sealed.tag.length !== TAG_BYTES) {
    throw new CryptoError('INVALID_FORMAT', 'The sealed value has a wrong nonce or tag size.');
  }
  const decipher = createDecipheriv('aes-256-gcm', key, sealed.nonce);
  decipher.setAAD(associatedData);
  decipher.setAuthTag(sealed.tag);
  try {
    return Buffer.concat([decipher.update(sealed.ciphertext), decipher.final()]);
  } catch {
    throw new CryptoError('DECRYPT_FAILED', 'The value could not be decrypted or was changed.');
  }
}
