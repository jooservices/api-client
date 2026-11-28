import { open, seal } from './aead.js';
import { CryptoError } from './errors.js';

export interface FieldLocation {
  readonly table: string;
  readonly column: string;
  readonly rowId: string;
}

const VERSION = 'v1';

const associatedData = (where: FieldLocation): Buffer =>
  Buffer.from([where.table, where.column, where.rowId].join('\u0000'));

/** Encrypts one value; the location is authenticated so ciphertext cannot be moved to another row or column. */
export function encryptField(key: Uint8Array, value: string, where: FieldLocation): string {
  const sealed = seal(key, Buffer.from(value, 'utf8'), associatedData(where));
  return [
    VERSION,
    sealed.nonce.toString('base64'),
    sealed.tag.toString('base64'),
    sealed.ciphertext.toString('base64'),
  ].join(':');
}

/** Decrypts a value written by `encryptField` for the same location. */
export function decryptField(key: Uint8Array, stored: string, where: FieldLocation): string {
  const [version, nonce, tag, ciphertext, ...extra] = stored.split(':');
  if (version !== VERSION || nonce === undefined || tag === undefined || ciphertext === undefined || extra.length > 0) {
    throw new CryptoError('INVALID_FORMAT', 'The stored value is not an encrypted field.');
  }
  const plain = open(
    key,
    {
      nonce: Buffer.from(nonce, 'base64'),
      tag: Buffer.from(tag, 'base64'),
      ciphertext: Buffer.from(ciphertext, 'base64'),
    },
    associatedData(where),
  );
  return plain.toString('utf8');
}
