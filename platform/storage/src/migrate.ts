import { createHash } from 'node:crypto';
import { copyFileSync, rmSync } from 'node:fs';
import { openConnection, type Connection } from './connection.js';
import { StorageError } from './errors.js';

export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly sql: string;
}

export type CheckedMigration = Migration & { readonly checksum: string };

export interface MigrationResult {
  readonly from: number;
  readonly to: number;
  readonly applied: number[];
  readonly backupPath: string | null;
}

const checksum = (sql: string): string => createHash('sha256').update(sql).digest('hex');

function ensureTable(connection: Connection): void {
  connection.exec(`CREATE TABLE IF NOT EXISTS schema_migration (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    checksum TEXT NOT NULL,
    applied_at TEXT NOT NULL
  )`);
}

interface AppliedRow {
  version: number;
  name: string;
  checksum: string;
}

function readApplied(connection: Connection): AppliedRow[] {
  return connection
    .prepare('SELECT version, name, checksum FROM schema_migration ORDER BY version')
    .all() as AppliedRow[];
}

/** Refuses a database made by a newer build and one whose applied migrations were edited. */
export function verifyApplied(applied: readonly AppliedRow[], known: readonly CheckedMigration[]): void {
  const latest = Math.max(0, ...known.map((m) => m.version));
  const newest = applied.at(-1)?.version ?? 0;
  if (newest > latest) {
    throw new StorageError(
      'NEWER_DATABASE',
      `The database is at schema version ${String(newest)}, but this build only knows version ${String(latest)}. Update the application.`,
    );
  }
  for (const row of applied) {
    const migration = known.find((m) => m.version === row.version);
    if (migration === undefined) {
      throw new StorageError(
        'UNKNOWN_MIGRATION',
        `Applied migration ${String(row.version)} is not part of this build.`,
      );
    }
    if (migration.checksum !== row.checksum) {
      throw new StorageError(
        'CHECKSUM_MISMATCH',
        `Migration ${String(row.version)} (${row.name}) was changed after it was applied.`,
      );
    }
  }
}

export function withChecksums(migrations: readonly Migration[]): CheckedMigration[] {
  return [...migrations].sort((a, b) => a.version - b.version).map((m) => ({ ...m, checksum: checksum(m.sql) }));
}

function apply(connection: Connection, migration: CheckedMigration, now: () => Date): void {
  connection.transaction(() => {
    connection.exec(migration.sql);
    connection
      .prepare('INSERT INTO schema_migration (version, name, checksum, applied_at) VALUES (?, ?, ?, ?)')
      .run(migration.version, migration.name, migration.checksum, now().toISOString());
  })();
}

function applyAll(connection: Connection, pending: CheckedMigration[], now: () => Date, recover: () => void): void {
  try {
    for (const migration of pending) apply(connection, migration, now);
  } catch (error) {
    connection.close();
    recover();
    throw new StorageError('MIGRATION_FAILED', `Migration failed: ${String(error)}`);
  }
}

async function run(
  connection: Connection,
  path: string,
  known: CheckedMigration[],
  now: () => Date,
): Promise<MigrationResult> {
  ensureTable(connection);
  const applied = readApplied(connection);
  verifyApplied(applied, known);
  const from = applied.at(-1)?.version ?? 0;
  const pending = known.filter((m) => m.version > from);
  const last = pending.at(-1);
  if (last === undefined) return { from, to: from, applied: [], backupPath: null };
  const backupPath = from === 0 ? null : `${path}.backup-v${String(from)}`;
  if (backupPath !== null) await connection.backup(backupPath);
  applyAll(connection, pending, now, () => {
    if (backupPath !== null) restore(path, backupPath);
  });
  return { from, to: last.version, applied: pending.map((m) => m.version), backupPath };
}

/**
 * Applies the pending migrations in order. A database that already has data is backed up next to its file first
 * with SQLite's online backup API; a failed migration restores that backup.
 */
export async function migrate(
  path: string,
  migrations: readonly Migration[],
  now: () => Date = () => new Date(),
): Promise<MigrationResult> {
  const connection = openConnection(path);
  try {
    return await run(connection, path, withChecksums(migrations), now);
  } finally {
    if (connection.open) connection.close();
  }
}

function restore(path: string, backupPath: string): void {
  for (const suffix of ['-wal', '-shm']) rmSync(path + suffix, { force: true });
  copyFileSync(backupPath, path);
}
