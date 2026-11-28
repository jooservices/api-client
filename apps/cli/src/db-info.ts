import { existsSync, statSync } from 'node:fs';
import { openConnection } from '@api-client/storage';
import type { Row } from './format.js';

/** Path, schema version and size of the database; refuses when the file does not exist yet. */
export function readDatabaseInfo(path: string): Row | undefined {
  if (!existsSync(path)) return undefined;
  const connection = openConnection(path, { readonly: true });
  try {
    const table = connection.prepare("SELECT 1 AS found FROM sqlite_master WHERE name = 'schema_migration'").get();
    const version =
      table === undefined
        ? 0
        : (connection.prepare('SELECT coalesce(max(version), 0) AS v FROM schema_migration').get() as { v: number }).v;
    return { path, schemaVersion: version, sizeBytes: statSync(path).size };
  } finally {
    connection.close();
  }
}
