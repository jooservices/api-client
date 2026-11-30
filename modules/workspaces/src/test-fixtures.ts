import { profileMigrations } from '@api-client/profiles';
import type { Connection } from '@api-client/storage';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import {
  ChangelogService,
  SqliteActivityLog,
  SqliteChangeNotices,
  SqliteChangelogRepository,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteNodeRepository,
  SqliteRequestContentRepository,
  SqliteTransaction,
  SqliteUndoRecords,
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

/** The parts every test of the tracked commands builds on: a database, a workspace, a clock, ids and the changelog. */
export interface ChangelogParts {
  readonly db: TestDatabase;
  readonly workspaceId: string;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly nodes: SqliteNodeRepository;
  readonly contents: SqliteRequestContentRepository;
  readonly activity: SqliteActivityLog;
  readonly changelog: ChangelogService;
  /** Moves the clock on by the minutes. */
  readonly tick: (minutes?: number) => void;
}

/** A migrated database with a profile and a workspace; the clock moves on by `stepMs` at every reading. */
export async function changelogParts(start: string, stepMs: number): Promise<ChangelogParts> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  const c = db.connection;
  c.prepare(
    "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
  ).run();
  let n = 0;
  let now = new Date(start).getTime();
  const clock = {
    now: () => {
      now += stepMs;
      return new Date(now);
    },
  };
  const ids = { next: () => `id${String((n += 1))}` };
  const nodes = new SqliteNodeRepository(c);
  const contents = new SqliteRequestContentRepository(c);
  const activity = new SqliteActivityLog(c);
  const workspaceId = workspaceService(c, activity, clock, ids).create('p1', {
    name: 'Alpha',
    description: '',
    template: 'blank',
  }).id;
  const changelog = new ChangelogService({
    nodes,
    contents,
    entries: new SqliteChangelogRepository(c),
    undo: new SqliteUndoRecords(c),
    notices: new SqliteChangeNotices(c),
    transaction: new SqliteTransaction(c),
    clock,
    ids,
  });
  return {
    db,
    workspaceId,
    clock,
    ids,
    nodes,
    contents,
    activity,
    changelog,
    tick: (minutes = 1) => {
      now += minutes * 60_000;
    },
  };
}
