import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate, openConnection, platformMigrations, type Connection, type Migration } from '@api-client/storage';

export interface TestDatabase {
  readonly path: string;
  readonly connection: Connection;
  dispose(): void;
}

/** A migrated database in a temporary folder; `dispose` closes it and removes the folder. */
export async function createTestDatabase(extra: readonly Migration[] = []): Promise<TestDatabase> {
  const folder = mkdtempSync(join(tmpdir(), 'apic-test-'));
  const path = join(folder, 'test.db');
  await migrate(path, [...platformMigrations, ...extra]);
  const connection = openConnection(path);
  return {
    path,
    connection,
    dispose: () => {
      connection.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
