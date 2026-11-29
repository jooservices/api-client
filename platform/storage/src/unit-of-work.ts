import type { Connection } from './connection.js';
import { StorageError } from './errors.js';

export interface RetryOptions {
  readonly attempts?: number;
  readonly delayMs?: number;
  readonly sleep?: (ms: number) => void;
}

const isBusy = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && typeof error.code === 'string' && error.code.startsWith('SQLITE_BUSY');

const defaultSleep = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

/**
 * Runs one user action in one write transaction (`BEGIN IMMEDIATE`). When another writer holds the lock the start is
 * retried a bounded number of times with a growing delay; the work itself is never retried. Inside a transaction that is
 * already open the work simply joins it, so a larger unit of work can contain smaller ones and one error undoes all.
 */
export function unitOfWork<T>(connection: Connection, work: () => T, options: RetryOptions = {}): T {
  if (connection.inTransaction) return work();
  const attempts = options.attempts ?? 5;
  const sleep = options.sleep ?? defaultSleep;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      connection.exec('BEGIN IMMEDIATE');
    } catch (error) {
      if (!isBusy(error)) throw error;
      if (attempt === attempts) throw new StorageError('BUSY', 'The database is locked by another writer.');
      sleep((options.delayMs ?? 20) * attempt);
      continue;
    }
    return runInTransaction(connection, work);
  }
  throw new StorageError('BUSY', 'The database is locked by another writer.');
}

function runInTransaction<T>(connection: Connection, work: () => T): T {
  try {
    const result = work();
    connection.exec('COMMIT');
    return result;
  } catch (error) {
    connection.exec('ROLLBACK');
    throw error;
  }
}
