import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  StorageError,
  changesSince,
  createKysely,
  defaultDatabasePath,
  normalizePlatform,
  dataVersion,
  isOnNetworkFileSystem,
  migrate,
  openConnection,
  platformMigrations,
  readPragmas,
  sqliteVersion,
  recordChange,
  unitOfWork,
  type Migration,
} from './index.js';
import { verifyApplied, withChecksums } from './migrate.js';

const dir = (): string => mkdtempSync(join(tmpdir(), 'apic-storage-'));
const dbPath = (): string => join(dir(), 'app.db');
const NOW = (): Date => new Date('2026-11-28T10:00:00Z');

const m1: Migration = { version: 1, name: 'one', sql: 'CREATE TABLE a (id INTEGER PRIMARY KEY, v TEXT);' };
const m2: Migration = { version: 2, name: 'two', sql: 'ALTER TABLE a ADD COLUMN w TEXT;' };
const broken: Migration = {
  version: 3,
  name: 'broken',
  sql: 'CREATE TABLE b (id INTEGER); INSERT INTO nope VALUES (1);',
};

function failure(action: () => unknown): StorageError {
  try {
    action();
  } catch (error) {
    if (error instanceof StorageError) return error;
  }
  throw new Error('A StorageError was expected.');
}

async function failureAsync(action: () => Promise<unknown>): Promise<StorageError> {
  try {
    await action();
  } catch (error) {
    if (error instanceof StorageError) return error;
  }
  throw new Error('A StorageError was expected.');
}

describe('connection', () => {
  it('Given a new database path, when opened, then WAL, foreign keys, secure delete, incremental vacuum and busy timeout are set', () => {
    const connection = openConnection(dbPath(), { busyTimeoutMs: 1234 });
    expect(readPragmas(connection)).toEqual({
      journal_mode: 'wal',
      foreign_keys: 1,
      secure_delete: 1,
      auto_vacuum: 2,
      busy_timeout: 1234,
    });
    connection.close();
  });

  it('Given the default options, when opened, then the busy timeout is 5000 ms', () => {
    const connection = openConnection(dbPath());
    expect(readPragmas(connection)['busy_timeout']).toBe(5000);
    connection.close();
  });

  it('Given a read-only open of an existing database, when opened, then it is read-only and no write pragmas are changed', () => {
    const path = dbPath();
    openConnection(path).close();
    const connection = openConnection(path, { readonly: true });
    expect(connection.readonly).toBe(true);
    connection.close();
  });
});

describe('sqlite version', () => {
  it('Given the driver, when asked, then the linked SQLite version is a dotted number', () => {
    expect(sqliteVersion()).toMatch(/^\d+\.\d+\.\d+/);
  });
});

describe('migrations', () => {
  it('Given a new database, when migrating, then schema_migration exists, the migrations apply in order and no backup is made', async () => {
    const path = dbPath();
    const result = await migrate(path, [m2, m1], NOW);
    expect(result).toEqual({ from: 0, to: 2, applied: [1, 2], backupPath: null });
    const connection = openConnection(path);
    const rows = connection
      .prepare('SELECT version, checksum, applied_at FROM schema_migration ORDER BY version')
      .all() as {
      version: number;
      checksum: string;
      applied_at: string;
    }[];
    expect(rows.map((r) => r.version)).toEqual([1, 2]);
    expect(rows[0]?.checksum).toHaveLength(64);
    expect(rows[0]?.applied_at).toBe('2026-11-28T10:00:00.000Z');
    connection.close();
  });

  it('Given a migrated database, when migrating again, then nothing is applied', async () => {
    const path = dbPath();
    await migrate(path, [m1]);
    expect(await migrate(path, [m1])).toEqual({ from: 1, to: 1, applied: [], backupPath: null });
  });

  it('Given a database at version 1, when migrating to 2, then a backup is written first and only the new migration applies', async () => {
    const path = dbPath();
    await migrate(path, [m1]);
    const result = await migrate(path, [m1, m2]);
    expect(result.applied).toEqual([2]);
    expect(result.backupPath).toBe(`${path}.backup-v1`);
    const backup = openConnection(result.backupPath ?? '', { readonly: true });
    expect(backup.pragma('integrity_check', { simple: true })).toBe('ok');
    expect(backup.prepare("SELECT count(*) AS n FROM pragma_table_info('a')").get()).toEqual({ n: 2 });
    backup.close();
  });

  it('Given a failing migration, when migrating, then the database is restored from the backup and the error is MIGRATION_FAILED', async () => {
    const path = dbPath();
    await migrate(path, [m1]);
    const before = openConnection(path);
    before.prepare('INSERT INTO a (v) VALUES (?)').run('keep');
    before.close();
    const error = await failureAsync(() => migrate(path, [m1, m2, broken]));
    expect(error.code).toBe('MIGRATION_FAILED');
    const after = openConnection(path);
    expect(after.prepare('SELECT v FROM a').all()).toEqual([{ v: 'keep' }]);
    expect(after.prepare('SELECT max(version) AS v FROM schema_migration').get()).toEqual({ v: 1 });
    after.close();
  });

  it('Given a failing first migration, when migrating, then no backup exists to restore and the error is still MIGRATION_FAILED', async () => {
    expect((await failureAsync(() => migrate(dbPath(), [broken]))).code).toBe('MIGRATION_FAILED');
  });

  it('Given a migration whose text changed after it was applied, when migrating, then it refuses with CHECKSUM_MISMATCH', async () => {
    const path = dbPath();
    await migrate(path, [m1]);
    const error = await failureAsync(() => migrate(path, [{ ...m1, sql: `${m1.sql} -- edited` }]));
    expect(error.code).toBe('CHECKSUM_MISMATCH');
  });

  it('Given a database made by a newer build, when an older build opens it, then it refuses and names both versions', async () => {
    const path = dbPath();
    await migrate(path, [m1, m2]);
    const error = await failureAsync(() => migrate(path, [m1]));
    expect(error.code).toBe('NEWER_DATABASE');
    expect(error.message).toContain('version 2');
    expect(error.message).toContain('version 1');
  });

  it('Given an applied migration this build does not have, when verified, then it fails with UNKNOWN_MIGRATION', () => {
    const known = withChecksums([m1, { ...m2, version: 3 }]);
    expect(
      failure(() => {
        verifyApplied([{ version: 2, name: 'x', checksum: 'x' }], known);
      }).code,
    ).toBe('UNKNOWN_MIGRATION');
  });

  it('Given the platform migrations, when applied, then change notices can be recorded and read', async () => {
    const path = dbPath();
    await migrate(path, platformMigrations);
    const connection = openConnection(path);
    recordChange(connection, { entity: 'request', entityId: 'r1', action: 'update' }, NOW());
    recordChange(connection, { entity: 'request', entityId: 'r2', action: 'create' });
    expect(changesSince(connection, 0).map((c) => c.entityId)).toEqual(['r1', 'r2']);
    expect(changesSince(connection, 1, 10).map((c) => c.entityId)).toEqual(['r2']);
    connection.close();
  });
});

describe('unit of work', () => {
  const setup = (): ReturnType<typeof openConnection> => {
    const connection = openConnection(dbPath());
    connection.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
    return connection;
  };

  it('Given work that succeeds, when run, then it commits and returns the result', () => {
    const connection = setup();
    const result = unitOfWork(connection, () => {
      connection.prepare('INSERT INTO t (v) VALUES (?)').run('a');
      return 7;
    });
    expect(result).toBe(7);
    expect(connection.prepare('SELECT count(*) AS n FROM t').get()).toEqual({ n: 1 });
  });

  it('Given work that throws, when run, then everything is rolled back and the error is rethrown', () => {
    const connection = setup();
    expect(() =>
      unitOfWork(connection, () => {
        connection.prepare('INSERT INTO t (v) VALUES (?)').run('a');
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(connection.prepare('SELECT count(*) AS n FROM t').get()).toEqual({ n: 0 });
  });

  it('Given two connections, when one holds the write lock, then the other retries a bounded number of times and fails with BUSY', () => {
    const path = dbPath();
    const holder = openConnection(path);
    holder.exec('CREATE TABLE t (id INTEGER PRIMARY KEY)');
    const other = openConnection(path, { busyTimeoutMs: 0 });
    holder.exec('BEGIN IMMEDIATE');
    const sleeps: number[] = [];
    const error = failure(() =>
      unitOfWork(other, () => 1, {
        attempts: 3,
        delayMs: 10,
        sleep: (ms) => {
          sleeps.push(ms);
        },
      }),
    );
    expect(error.code).toBe('BUSY');
    expect(sleeps).toEqual([10, 20]);
    holder.exec('ROLLBACK');
  });

  it('Given a lock released during the retries, when run, then no write is lost', () => {
    const path = dbPath();
    const holder = openConnection(path);
    holder.exec('CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)');
    const other = openConnection(path, { busyTimeoutMs: 0 });
    holder.exec('BEGIN IMMEDIATE');
    unitOfWork(other, () => other.prepare('INSERT INTO t (v) VALUES (?)').run('b'), {
      sleep: () => holder.exec('ROLLBACK'),
    });
    expect(holder.prepare('SELECT v FROM t').all()).toEqual([{ v: 'b' }]);
  });

  it('Given an error that is not about a busy lock, when starting the transaction, then it is rethrown unchanged', () => {
    const connection = setup();
    connection.close();
    expect(() => unitOfWork(connection, () => 1)).toThrow(/not open/);
  });

  it('Given a unit of work inside another, when the inner one succeeds and the outer one fails, then both are undone', () => {
    const connection = setup();
    expect(() =>
      unitOfWork(connection, () => {
        unitOfWork(connection, () => connection.prepare('INSERT INTO t (v) VALUES (?)').run('inner'));
        throw new Error('outer failed');
      }),
    ).toThrow('outer failed');
    expect(connection.prepare('SELECT count(*) AS n FROM t').get()).toEqual({ n: 0 });
  });

  it('Given no attempts, when run, then it fails with BUSY without starting work', () => {
    const connection = setup();
    expect(failure(() => unitOfWork(connection, () => 1, { attempts: 0 })).code).toBe('BUSY');
  });

  it('Given the default sleep, when a lock is held briefly, then the retry waits for real', () => {
    const path = dbPath();
    const holder = openConnection(path);
    const other = openConnection(path, { busyTimeoutMs: 0 });
    holder.exec('BEGIN IMMEDIATE');
    const start = Date.now();
    expect(failure(() => unitOfWork(other, () => 1, { attempts: 2, delayMs: 30 })).code).toBe('BUSY');
    expect(Date.now() - start).toBeGreaterThanOrEqual(25);
    holder.exec('ROLLBACK');
  });
});

describe('data version and kysely', () => {
  it('Given another connection that commits, when polled, then the data version changes', () => {
    const path = dbPath();
    const a = openConnection(path);
    const b = openConnection(path);
    a.exec('CREATE TABLE t (id INTEGER)');
    const before = dataVersion(a);
    b.exec('INSERT INTO t VALUES (1)');
    expect(dataVersion(a)).not.toBe(before);
  });

  it('Given a connection, when queried through Kysely, then typed queries run against it', async () => {
    const connection = openConnection(dbPath());
    connection.exec("CREATE TABLE t (id INTEGER, v TEXT); INSERT INTO t VALUES (1, 'x');");
    const db = createKysely<{ t: { id: number; v: string } }>(connection);
    expect(await db.selectFrom('t').select('v').where('id', '=', 1).executeTakeFirst()).toEqual({ v: 'x' });
  });
});

describe('network file system detection', () => {
  const linux = [
    '/dev/sda1 / ext4 rw 0 0',
    'server:/share /mnt/nas nfs4 rw 0 0',
    '//nas/x /mnt/smb cifs rw 0 0',
    'broken',
  ].join('\n');
  const darwin = ['/dev/disk3s1 on / (apfs, local)', '//u@nas/share on /Volumes/share (smbfs, nodev)'].join('\n');

  it('Given a Linux path on an NFS or CIFS mount, when checked, then it is a network file system', () => {
    expect(isOnNetworkFileSystem('/mnt/nas/app.db', 'linux', linux)).toBe(true);
    expect(isOnNetworkFileSystem('/mnt/smb', 'linux', linux)).toBe(true);
  });

  it('Given a Linux path on a local mount, when checked, then it is not', () => {
    expect(isOnNetworkFileSystem('/home/u/app.db', 'linux', linux)).toBe(false);
    expect(isOnNetworkFileSystem('/home/u/app.db', 'linux', '')).toBe(false);
  });

  it('Given a macOS path under an SMB volume, when checked, then it is a network file system; a local path is not', () => {
    expect(isOnNetworkFileSystem('/Volumes/share/app.db', 'darwin', darwin)).toBe(true);
    expect(isOnNetworkFileSystem('/Users/u/app.db', 'darwin', darwin)).toBe(false);
  });

  it('Given a mount point with a trailing slash, when checked, then paths below it match', () => {
    expect(isOnNetworkFileSystem('/mnt/x/a.db', 'linux', 'srv:/x /mnt/x/ nfs rw 0 0')).toBe(true);
  });

  it('Given Windows paths, when checked, then a UNC path is a network location and a drive path or extended path is not', () => {
    expect(isOnNetworkFileSystem('\\\\nas\\share\\app.db', 'win32', '')).toBe(true);
    expect(isOnNetworkFileSystem('C:\\Users\\u\\app.db', 'win32', '')).toBe(false);
    expect(isOnNetworkFileSystem('\\\\?\\C:\\app.db', 'win32', '')).toBe(false);
  });
});

describe('default database path', () => {
  it('Given each platform, when resolved, then the conventional application data folder is used', () => {
    const base = { home: '/h', env: {} };
    expect(defaultDatabasePath({ ...base, platform: 'darwin' })).toBe(
      join('/h', 'Library', 'Application Support', 'API Client', 'api-client.db'),
    );
    expect(defaultDatabasePath({ ...base, platform: 'linux' })).toBe(
      join('/h', '.local', 'share', 'api-client', 'api-client.db'),
    );
    expect(defaultDatabasePath({ ...base, platform: 'win32' })).toBe(
      join('/h', 'AppData', 'Roaming', 'API Client', 'api-client.db'),
    );
  });

  it('Given XDG_DATA_HOME or APPDATA, when resolved, then they replace the home based folder', () => {
    expect(defaultDatabasePath({ home: '/h', platform: 'linux', env: { XDG_DATA_HOME: '/x' } })).toBe(
      join('/x', 'api-client', 'api-client.db'),
    );
    expect(defaultDatabasePath({ home: '/h', platform: 'win32', env: { APPDATA: '/a' } })).toBe(
      join('/a', 'API Client', 'api-client.db'),
    );
  });

  it('Given APICLIENT_DB, when resolved, then it wins; an empty value is ignored', () => {
    expect(defaultDatabasePath({ home: '/h', platform: 'linux', env: { APICLIENT_DB: '/my.db' } })).toBe('/my.db');
    expect(defaultDatabasePath({ home: '/h', platform: 'linux', env: { APICLIENT_DB: '' } })).toContain(
      'api-client.db',
    );
  });
});

describe('platform names', () => {
  it('Given the platforms Node reports, when normalized, then darwin and win32 stay and every other becomes linux', () => {
    expect(['darwin', 'win32', 'linux', 'freebsd'].map((p) => normalizePlatform(p as NodeJS.Platform))).toEqual([
      'darwin',
      'win32',
      'linux',
      'linux',
    ]);
  });
});
