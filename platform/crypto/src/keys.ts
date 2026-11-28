import { randomBytes } from 'node:crypto';
import { open, seal, type Sealed } from './aead.js';
import { deriveKey, type KdfParams } from './kdf.js';

const WRAP_CONTEXT = Buffer.from('api-client:data-key');

export interface WrappedKey {
  readonly params: KdfParams;
  readonly sealed: Sealed;
}

/** A new random 256-bit data key. */
export function generateDataKey(): Buffer {
  return randomBytes(32);
}

/** Overwrites key material; call on lock and sign-out. */
export function zero(...buffers: Uint8Array[]): void {
  for (const buffer of buffers) buffer.fill(0);
}

/** Wraps the data key with a key derived from the password; only the wrap is stored. */
export function wrapDataKey(dataKey: Uint8Array, password: string, params: KdfParams): WrappedKey {
  const kek = deriveKey(password, params);
  try {
    return { params, sealed: seal(kek, dataKey, WRAP_CONTEXT) };
  } finally {
    zero(kek);
  }
}

/** Recovers the data key; the stored parameters are used, so tuning later does not break old wraps. */
export function unwrapDataKey(wrapped: WrappedKey, password: string): Buffer {
  const kek = deriveKey(password, wrapped.params);
  try {
    return open(kek, wrapped.sealed, WRAP_CONTEXT);
  } finally {
    zero(kek);
  }
}

/** Changing the password re-wraps the same data key; no stored value is re-encrypted. */
export function rewrapDataKey(
  wrapped: WrappedKey,
  oldPassword: string,
  newPassword: string,
  params: KdfParams,
): WrappedKey {
  const dataKey = unwrapDataKey(wrapped, oldPassword);
  try {
    return wrapDataKey(dataKey, newPassword, params);
  } finally {
    zero(dataKey);
  }
}
