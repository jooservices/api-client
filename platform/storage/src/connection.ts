import Database from 'better-sqlite3';

export type Connection = Database.Database;

export interface OpenOptions {
  readonly busyTimeoutMs?: number;
  readonly readonly?: boolean;
}

const DEFAULT_BUSY_TIMEOUT_MS = 5000;

/** Opens the application database with the pragmas of architecture section 10.2. */
export function openConnection(path: string, options: OpenOptions = {}): Connection {
  const connection = new Database(path, { readonly: options.readonly ?? false });
  connection.pragma(`busy_timeout = ${String(options.busyTimeoutMs ?? DEFAULT_BUSY_TIMEOUT_MS)}`);
  if (!connection.readonly) {
    // auto_vacuum only applies to a database that has no tables yet, so it comes first.
    connection.pragma('auto_vacuum = INCREMENTAL');
    connection.pragma('journal_mode = WAL');
    connection.pragma('secure_delete = ON');
  }
  connection.pragma('foreign_keys = ON');
  return connection;
}

/** Reads the pragmas that the architecture requires, for diagnostics and tests. */
export function readPragmas(connection: Connection): Record<string, string | number> {
  const read = (name: string): string | number => connection.pragma(name, { simple: true }) as string | number;
  return {
    journal_mode: read('journal_mode'),
    foreign_keys: read('foreign_keys'),
    secure_delete: read('secure_delete'),
    auto_vacuum: read('auto_vacuum'),
    busy_timeout: read('busy_timeout'),
  };
}

/** The version of the SQLite library that is linked into the driver. */
export function sqliteVersion(): string {
  const connection = new Database(':memory:');
  try {
    return (connection.prepare('SELECT sqlite_version() AS v').get() as { v: string }).v;
  } finally {
    connection.close();
  }
}
