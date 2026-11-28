export type StorageErrorCode =
  'BUSY' | 'CHECKSUM_MISMATCH' | 'MIGRATION_FAILED' | 'NEWER_DATABASE' | 'UNKNOWN_MIGRATION';

/** Typed error with a stable code so callers never parse messages. */
export class StorageError extends Error {
  public readonly code: StorageErrorCode;

  public constructor(code: StorageErrorCode, message: string) {
    super(message);
    this.name = 'StorageError';
    this.code = code;
  }
}
