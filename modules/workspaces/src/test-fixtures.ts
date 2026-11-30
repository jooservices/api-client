import { profileMigrations } from '@api-client/profiles';
import type { Connection } from '@api-client/storage';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import {
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteWorkspaceRepository,
  WorkspaceService,
  workspaceMigrations,
  type ActivityLog,
  type Clock,
  type IdGenerator,
} from './index.js';

/** A workspace service over the real SQLite repositories, for the tests of this module. */
export function workspaceService(
  connection: Connection,
  activity: ActivityLog,
  clock: Clock,
  ids: IdGenerator,
): WorkspaceService {
  return new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(connection),
    documents: new SqliteDocumentRepository(connection),
    elements: new SqliteElementRepository(connection),
    activity,
    clock,
    ids,
  });
}

/** A migrated database with one profile and a workspace made from the template, for the tests of this module. */
export async function workspaceInDatabase(
  template: 'blank' | 'api-testing' = 'blank',
): Promise<{ db: TestDatabase; workspaces: WorkspaceService; workspaceId: string }> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare('INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, ?, 0, ?)')
    .run('p1', 'p1', '2026-01-01T00:00:00.000Z');
  let n = 0;
  const workspaces = workspaceService(
    db.connection,
    new SqliteActivityLog(db.connection),
    { now: () => new Date('2026-11-28T10:00:00Z') },
    { next: () => `w${String((n += 1))}` },
  );
  const workspaceId = workspaces.create('p1', { name: 'Alpha', description: '', template }).id;
  return { db, workspaces, workspaceId };
}
