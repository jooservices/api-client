export type CryptoErrorCode = 'DECRYPT_FAILED' | 'INVALID_FORMAT' | 'INVALID_KEY' | 'UNSUPPORTED_KDF';

/** Typed error with a stable code so callers never parse messages. */
export class CryptoError extends Error {
  public readonly code: CryptoErrorCode;

  public constructor(code: CryptoErrorCode, message: string) {
    super(message);
    this.name = 'CryptoError';
    this.code = code;
  }
}
