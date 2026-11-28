import { randomBytes, timingSafeEqual } from 'node:crypto';
import {
  defaultParams,
  deriveKey,
  generateDataKey,
  wrapDataKey,
  type KdfParams,
  type WrappedKey,
} from '@api-client/crypto';
import type { KeyWrapper, NewKeys, PasswordHasher, StoredWrap } from '../application/index.js';

/** A recovery key has high entropy, so a cheap key derivation is enough for its wrap. */
const RECOVERY_PARAMS = (): KdfParams => ({
  algorithm: 'scrypt',
  salt: randomBytes(16).toString('base64'),
  n: 16384,
  r: 8,
  p: 1,
});

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** 160 random bits as 32 base32 characters in groups of four: ABCD-EFGH-... */
export function newRecoveryKey(): string {
  const bytes = randomBytes(20);
  let bits = 0;
  let value = 0;
  let text = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      text += BASE32.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  return text.replace(/(.{4})(?=.)/g, '$1-');
}

/** The form of a recovery key that is fed to the key derivation: no dashes, upper case. */
export const recoverySecret = (recoveryKey: string): string => recoveryKey.replaceAll('-', '').toUpperCase();

const serialize = (kind: StoredWrap['kind'], wrapped: WrappedKey): StoredWrap => ({
  kind,
  kdfParams: JSON.stringify(wrapped.params),
  wrappedKey: JSON.stringify({
    nonce: wrapped.sealed.nonce.toString('base64'),
    tag: wrapped.sealed.tag.toString('base64'),
    ciphertext: wrapped.sealed.ciphertext.toString('base64'),
  }),
});

/** The password hash is a separate derivation from the one that wraps the data key, so it never reveals that key. */
export class CryptoPasswordHasher implements PasswordHasher {
  public constructor(private readonly params: () => KdfParams = defaultParams) {}

  public hash(password: string): string {
    const params = this.params();
    return JSON.stringify({ params, hash: deriveKey(password, params).toString('base64') });
  }

  public verify(password: string, hash: string): boolean {
    const stored = JSON.parse(hash) as { params: KdfParams; hash: string };
    const expected = Buffer.from(stored.hash, 'base64');
    const actual = deriveKey(password, stored.params);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}

/** Wraps a fresh data key with the password and with a new recovery key. */
export class CryptoKeyWrapper implements KeyWrapper {
  public constructor(private readonly params: () => KdfParams = defaultParams) {}

  public createKeys(password: string): NewKeys {
    const dataKey = generateDataKey();
    const recoveryKey = newRecoveryKey();
    return {
      dataKey,
      recoveryKey,
      wraps: [
        serialize('password', wrapDataKey(dataKey, password, this.params())),
        serialize('recovery', wrapDataKey(dataKey, recoverySecret(recoveryKey), RECOVERY_PARAMS())),
      ],
    };
  }
}
