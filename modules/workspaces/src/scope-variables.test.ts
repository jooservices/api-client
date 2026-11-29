import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { newVariable, type Variable } from '@api-client/variables';
import { describe, expect, it } from 'vitest';
import {
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteNodeRepository,
  SqliteScopeVariables,
  SqliteWorkspaceRepository,
  UnknownScopeError,
  rootCollectionId,
  WorkspaceService,
  workspaceMigrations,
  type TreeNode,
} from './index.js';

interface Fixture {
  readonly db: TestDatabase;
  readonly store: SqliteScopeVariables;
  readonly workspaceId: string;
}

const collection = (id: string, workspaceId: string, kind: TreeNode['kind'] = 'collection'): TreeNode => ({
  id,
  workspaceId,
  parentId: undefined,
  kind,
  name: id,
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  method: undefined,
  protocol: undefined,
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
});

async function setup(): Promise<Fixture> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare('INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, ?, 0, ?)')
    .run('p1', 'p1', '2026-01-01T00:00:00.000Z');
  let n = 0;
  const workspaces = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(db.connection),
    documents: new SqliteDocumentRepository(db.connection),
    elements: new SqliteElementRepository(db.connection),
    activity: new SqliteActivityLog(db.connection),
    clock: { now: () => new Date('2026-11-28T10:00:00Z') },
    ids: { next: () => `w${String((n += 1))}` },
  });
  const workspaceId = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
  new SqliteNodeRepository(db.connection).insert(collection('c1', workspaceId));
  let rows = 0;
  return { db, workspaceId, store: new SqliteScopeVariables(db.connection, () => `row${String((rows += 1))}`) };
}

const v = (name: string, value: string): Variable => newVariable(name, value);

describe('stored scope variables', () => {
  it('Given variables saved in the global scope of a workspace, when listed, then they come back in order and other scopes are empty', async () => {
    const { db, store, workspaceId } = await setup();
    store.save({ kind: 'global', workspaceId }, [v('a', '1'), v('b', '2')]);
    expect(store.list({ kind: 'global', workspaceId }).map((x) => x.name)).toEqual(['a', 'b']);
    expect(store.list({ kind: 'collection', collectionId: 'c1' })).toEqual([]);
    expect(store.list({ kind: 'global', workspaceId: 'nobody' })).toEqual([]);
    db.dispose();
  });

  it('Given variables saved for a collection, when saved again, then the new list replaces the old one and an empty list removes the row', async () => {
    const { db, store } = await setup();
    const scope = { kind: 'collection' as const, collectionId: 'c1' };
    store.save(scope, [v('a', '1')]);
    store.save(scope, [v('b', '2')]);
    expect(store.list(scope).map((x) => x.name)).toEqual(['b']);
    store.save(scope, []);
    expect(store.list(scope)).toEqual([]);
    expect(db.connection.prepare('SELECT count(*) AS n FROM scope_variable').get()).toEqual({ n: 0 });
    db.dispose();
  });

  it('Given a collection that does not exist or a request node, when saving, then it is refused; listing finds nothing', async () => {
    const { db, store, workspaceId } = await setup();
    new SqliteNodeRepository(db.connection).insert(collection('r1', workspaceId, 'request'));
    expect(() => {
      store.save({ kind: 'collection', collectionId: 'missing' }, [v('a', '1')]);
    }).toThrow(UnknownScopeError);
    expect(() => {
      store.save({ kind: 'collection', collectionId: 'r1' }, [v('a', '1')]);
    }).toThrow('does not exist');
    expect(store.list({ kind: 'collection', collectionId: 'r1' })).toEqual([]);
    db.dispose();
  });

  it('Given several rows for one scope after a merge, when listed, then they are merged with the first name winning and saving leaves one row', async () => {
    const { db, store, workspaceId } = await setup();
    const insert = db.connection.prepare(
      "INSERT INTO scope_variable (id, workspace_id, scope, owner_id, variables) VALUES (?, ?, 'global', '', ?)",
    );
    insert.run('x1', workspaceId, JSON.stringify([v('a', 'first'), v('b', 'b')]));
    insert.run('x2', workspaceId, JSON.stringify([v('a', 'second'), v('c', 'c')]));
    const listed = store.list({ kind: 'global', workspaceId });
    expect(listed.map((x) => [x.name, x.currentValue])).toEqual([
      ['a', 'first'],
      ['b', 'b'],
      ['c', 'c'],
    ]);
    store.save({ kind: 'global', workspaceId }, listed);
    expect(db.connection.prepare('SELECT count(*) AS n FROM scope_variable').get()).toEqual({ n: 1 });
    db.dispose();
  });

  it('Given variables of a workspace, when the workspace is deleted, then its variables go with it', async () => {
    const { db, store, workspaceId } = await setup();
    store.save({ kind: 'global', workspaceId }, [v('a', '1')]);
    db.connection.prepare('DELETE FROM workspace WHERE id = ?').run(workspaceId);
    expect(db.connection.prepare('SELECT count(*) AS n FROM scope_variable').get()).toEqual({ n: 0 });
    db.dispose();
  });
});

describe('collection of a node', () => {
  it('Given nested nodes, when the collection of a node is asked, then it is the topmost collection; unknown ids and orphans have none', async () => {
    const { db, workspaceId } = await setup();
    const nodes = new SqliteNodeRepository(db.connection);
    nodes.insert({ ...collection('f1', workspaceId, 'folder'), parentId: 'c1' });
    nodes.insert({ ...collection('r1', workspaceId, 'request'), parentId: 'f1' });
    expect(rootCollectionId(nodes, 'r1')).toBe('c1');
    expect(rootCollectionId(nodes, 'f1')).toBe('c1');
    expect(rootCollectionId(nodes, 'c1')).toBe('c1');
    expect(rootCollectionId(nodes, 'missing')).toBeUndefined();
    nodes.insert(collection('loose', workspaceId, 'request'));
    expect(rootCollectionId(nodes, 'loose')).toBeUndefined();
    db.dispose();
  });
});
