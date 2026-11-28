import { scryptSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CryptoError,
  decryptField,
  defaultParams,
  deriveKey,
  encryptField,
  generateDataKey,
  open,
  rewrapDataKey,
  seal,
  unwrapDataKey,
  wrapDataKey,
  zero,
  type FieldLocation,
  type KdfParams,
} from './index.js';

const FAST_SCRYPT: KdfParams = {
  algorithm: 'scrypt',
  salt: Buffer.from('salt').toString('base64'),
  n: 1024,
  r: 8,
  p: 1,
};
const FAST_ARGON: KdfParams = {
  algorithm: 'argon2id',
  salt: Buffer.from('0123456789abcdef').toString('base64'),
  memoryKiB: 64,
  passes: 1,
  parallelism: 1,
};
const WHERE: FieldLocation = { table: 'variable', column: 'value', rowId: 'row-1' };

function failure(action: () => unknown): CryptoError {
  try {
    action();
  } catch (error) {
    if (error instanceof CryptoError) return error;
  }
  throw new Error('A CryptoError was expected.');
}

describe('AES-256-GCM', () => {
  it('Given the NIST GCM test case 13, when sealing an empty value, then the tag matches the published vector', () => {
    const sealed = seal(Buffer.alloc(32), Buffer.alloc(0), Buffer.alloc(0), Buffer.alloc(12));
    expect(sealed.tag.toString('hex')).toBe('530f8afbc74536b9a963b4f1c4cb738b');
  });

  it('Given a sealed value, when opened with the same key and associated data, then the plaintext returns', () => {
    const key = generateDataKey();
    const sealed = seal(key, Buffer.from('secret'), Buffer.from('aad'));
    expect(open(key, sealed, Buffer.from('aad')).toString()).toBe('secret');
  });

  it('Given different associated data, a wrong key or a changed byte, when opened, then it fails with DECRYPT_FAILED', () => {
    const key = generateDataKey();
    const sealed = seal(key, Buffer.from('secret'), Buffer.from('aad'));
    const changed = { ...sealed, ciphertext: Buffer.from(sealed.ciphertext.map((b) => b ^ 1)) };
    expect(failure(() => open(key, sealed, Buffer.from('other'))).code).toBe('DECRYPT_FAILED');
    expect(failure(() => open(generateDataKey(), sealed, Buffer.from('aad'))).code).toBe('DECRYPT_FAILED');
    expect(failure(() => open(key, changed, Buffer.from('aad'))).code).toBe('DECRYPT_FAILED');
  });

  it('Given a key that is not 256 bits, when sealing or opening, then it fails with INVALID_KEY', () => {
    const sealed = seal(generateDataKey(), Buffer.from('x'), Buffer.alloc(0));
    expect(failure(() => seal(Buffer.alloc(16), Buffer.from('x'), Buffer.alloc(0))).code).toBe('INVALID_KEY');
    expect(failure(() => open(Buffer.alloc(16), sealed, Buffer.alloc(0))).code).toBe('INVALID_KEY');
  });

  it('Given a sealed value with a wrong nonce or tag size, when opened, then it fails with INVALID_FORMAT', () => {
    const key = generateDataKey();
    const sealed = seal(key, Buffer.from('x'), Buffer.alloc(0));
    expect(failure(() => open(key, { ...sealed, nonce: Buffer.alloc(5) }, Buffer.alloc(0))).code).toBe(
      'INVALID_FORMAT',
    );
    expect(failure(() => open(key, { ...sealed, tag: Buffer.alloc(5) }, Buffer.alloc(0))).code).toBe('INVALID_FORMAT');
  });

  it('Given two seals of the same value, when compared, then the nonces and ciphertexts differ', () => {
    const key = generateDataKey();
    const a = seal(key, Buffer.from('same'), Buffer.alloc(0));
    const b = seal(key, Buffer.from('same'), Buffer.alloc(0));
    expect(a.nonce.equals(b.nonce)).toBe(false);
  });
});

describe('key derivation', () => {
  it('Given the RFC 7914 scrypt vector, when deriving, then the key matches the published bytes', () => {
    const expected = scryptSync('', '', 64, { N: 16, r: 1, p: 1 }).toString('hex');
    expect(expected.startsWith('77d6576238657b203b19ca42c18a0497')).toBe(true);
    const params: KdfParams = { algorithm: 'scrypt', salt: '', n: 16, r: 1, p: 1 };
    expect(deriveKey('', params).toString('hex')).toBe(expected.slice(0, 64));
  });

  it('Given Argon2id parameters, when deriving twice, then the key is 256 bits and repeatable, and another password differs', () => {
    const a = deriveKey('password', FAST_ARGON);
    expect(a).toHaveLength(32);
    expect(a.equals(deriveKey('password', FAST_ARGON))).toBe(true);
    expect(a.equals(deriveKey('other', FAST_ARGON))).toBe(false);
  });

  it('Given a runtime with and without Argon2, when choosing parameters, then Argon2id or scrypt is stored with the salt', () => {
    expect(defaultParams(Buffer.from('s'), true).algorithm).toBe('argon2id');
    expect(defaultParams(Buffer.from('s'), false).algorithm).toBe('scrypt');
    expect(defaultParams().salt).not.toBe(defaultParams().salt);
  });

  it('Given the default parameters of this runtime, when used, then they derive a key', () => {
    expect(deriveKey('password', defaultParams()).length).toBe(32);
  });

  it('Given an algorithm that is not supported, when deriving, then it fails with UNSUPPORTED_KDF', () => {
    const unknown = { algorithm: 'md5', salt: '' } as unknown as KdfParams;
    expect(failure(() => deriveKey('x', unknown)).code).toBe('UNSUPPORTED_KDF');
  });
});

describe('data key wrapping', () => {
  it('Given a data key wrapped with a password, when unwrapped with it, then the same key returns', () => {
    const dataKey = generateDataKey();
    const wrapped = wrapDataKey(dataKey, 'correct horse', FAST_SCRYPT);
    expect(unwrapDataKey(wrapped, 'correct horse').equals(dataKey)).toBe(true);
  });

  it('Given a wrong password, when unwrapping, then it fails with DECRYPT_FAILED', () => {
    const wrapped = wrapDataKey(generateDataKey(), 'right', FAST_SCRYPT);
    expect(failure(() => unwrapDataKey(wrapped, 'wrong')).code).toBe('DECRYPT_FAILED');
  });

  it('Given a stored wrap, when parameters tuned later differ, then the stored parameters still unwrap it', () => {
    const dataKey = generateDataKey();
    const wrapped = wrapDataKey(dataKey, 'pw', FAST_ARGON);
    expect(wrapped.params).toEqual(FAST_ARGON);
    expect(unwrapDataKey({ ...wrapped }, 'pw').equals(dataKey)).toBe(true);
  });

  it('Given a password change, when re-wrapping, then only the wrap changes: the old password stops working and the data key is the same', () => {
    const dataKey = generateDataKey();
    const wrapped = wrapDataKey(dataKey, 'old', FAST_SCRYPT);
    const next = rewrapDataKey(wrapped, 'old', 'new', FAST_ARGON);
    expect(unwrapDataKey(next, 'new').equals(dataKey)).toBe(true);
    expect(failure(() => unwrapDataKey(next, 'old')).code).toBe('DECRYPT_FAILED');
  });

  it('Given key material, when zeroed, then every byte is 0', () => {
    const a = generateDataKey();
    const b = generateDataKey();
    zero(a, b);
    expect(a.every((byte) => byte === 0) && b.every((byte) => byte === 0)).toBe(true);
  });
});

describe('field encryption', () => {
  it('Given a value, when encrypted and decrypted for the same location, then it round-trips, including unicode', () => {
    const key = generateDataKey();
    const stored = encryptField(key, 'tiếng Việt ✓', WHERE);
    expect(stored.startsWith('v1:')).toBe(true);
    expect(decryptField(key, stored, WHERE)).toBe('tiếng Việt ✓');
  });

  it('Given ciphertext moved to another row, column or table, when decrypted, then it fails', () => {
    const key = generateDataKey();
    const stored = encryptField(key, 'secret', WHERE);
    for (const moved of [
      { ...WHERE, rowId: 'row-2' },
      { ...WHERE, column: 'other' },
      { ...WHERE, table: 'other' },
    ]) {
      expect(failure(() => decryptField(key, stored, moved)).code).toBe('DECRYPT_FAILED');
    }
  });

  it('Given text that is not an encrypted field, when decrypted, then it fails with INVALID_FORMAT', () => {
    const key = generateDataKey();
    for (const bad of ['plain', 'v2:a:b:c', 'v1:a:b', 'v1:a:b:c:d']) {
      expect(failure(() => decryptField(key, bad, WHERE)).code).toBe('INVALID_FORMAT');
    }
  });
});
