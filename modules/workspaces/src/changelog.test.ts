import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  ChangelogService,
  CollectionService,
  SavedRequestService,
  SqliteActivityLog,
  SqliteChangeNotices,
  SqliteChangelogRepository,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteExampleRepository,
  SqliteNodeRepository,
  SqliteRequestContentRepository,
  SqliteTransaction,
  SqliteTrashRepository,
  SqliteUndoRecords,
  SqliteWorkspaceRepository,
  TrashService,
  WorkspaceError,
  WorkspaceService,
  diffStates,
  fieldChanges,
  isExpired,
  jsonDiff,
  rootsOf,
  summarise,
  undoChanges,
  workspaceMigrations,
  type Change,
  type ElementState,
  type TreeNode,
} from './index.js';
import { parentsFirst } from './application/index.js';

const node = (id: string, parentId: string | undefined, position = 0, name = id): TreeNode => ({
  id,
  workspaceId: 'w',
  parentId,
  kind: parentId === undefined ? 'collection' : 'request',
  name,
  position,
  description: '',
  tags: [],
  status: 'draft',
  method: undefined,
  protocol: undefined,
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
});

const state = (n: TreeNode, content?: string): ElementState => ({
  node: n,
  stored: content === undefined ? undefined : { content, createdBy: 'Ann' },
});

describe('changelog rules', () => {
  it('Given two states, when diffed, then created, deleted and changed elements are listed and a new modification time alone is not a change', () => {
    const a = state(node('a', undefined));
    const b = state(node('b', 'a'));
    const touched = state({ ...a.node, modifiedAt: '2027-01-01T00:00:00.000Z' });
    expect(diffStates(new Map([['a', a]]), new Map([['a', touched]]))).toEqual([]);
    const renamed = state({ ...a.node, name: 'New' });
    const changes = diffStates(
      new Map([
        ['a', a],
        ['b', b],
      ]),
      new Map([
        ['a', renamed],
        ['c', state(node('c', 'a'))],
      ]),
    );
    expect(changes.map((c) => c.id)).toEqual(['a', 'b', 'c']);
  });

  it('Given changes, when undone newest first, then created elements go and deleted or changed ones come back as they were', () => {
    const a = state(node('a', undefined));
    const b = state(node('b', 'a'));
    const changes: Change[] = [
      { id: 'b', before: undefined, after: b },
      { id: 'a', before: a, after: state({ ...a.node, name: 'X' }) },
    ];
    const current = new Map([
      ['a', state({ ...a.node, name: 'X' })],
      ['b', b],
    ]);
    expect([...undoChanges(current, changes).values()].map((s) => s.node.name)).toEqual(['a']);
  });

  it('Given element JSON, when diffed, then the differing fields are listed with their dotted paths and equal values are skipped', () => {
    expect(jsonDiff({ a: 1, b: { c: 'x', d: [1] } }, { a: 1, b: { c: 'y', d: [1] }, e: true })).toEqual([
      { path: 'b.c', before: 'x', after: 'y' },
      { path: 'e', before: undefined, after: true },
    ]);
    expect(jsonDiff(1, 1)).toEqual([]);
    expect(jsonDiff([1], [2], 'list')).toEqual([{ path: 'list', before: [1], after: [2] }]);
  });

  it('Given a change, when its fields are listed, then a new element lists its fields as created', () => {
    const fields = fieldChanges({ id: 'a', before: undefined, after: state(node('a', undefined)) });
    expect(fields).toEqual([{ path: '', before: undefined, after: expect.any(Object) as unknown }]);
  });

  it('Given changes, when summarised, then created, changed and deleted are named with their counts', () => {
    const a = state(node('a', undefined));
    const b = state(node('b', 'a'));
    expect(summarise([{ id: 'a', before: undefined, after: a }])).toBe('Created collection "a"');
    expect(
      summarise([
        { id: 'a', before: a, after: a },
        { id: 'b', before: b, after: b },
        { id: 'c', before: b, after: undefined },
      ]),
    ).toBe('Changed collection "a" and 1 more; Deleted request "b"');
  });

  it('Given a deletion date, when checked against the retention period, then older items are expired and newer ones are not', () => {
    const now = new Date('2026-11-28T10:00:00Z');
    expect(isExpired('2026-10-28T09:00:00.000Z', now, 30)).toBe(true);
    expect(isExpired('2026-10-30T10:00:00.000Z', now, 30)).toBe(false);
  });

  it('Given nodes, when their roots are found, then every node maps to its collection', () => {
    const roots = rootsOf([node('a', undefined), node('b', 'a'), node('c', 'b'), node('d', undefined)]);
    expect([...roots.entries()]).toEqual([
      ['a', 'a'],
      ['b', 'a'],
      ['c', 'a'],
      ['d', 'd'],
    ]);
  });

  it('Given states in any order, when sorted parents first, then every parent precedes its children', () => {
    const order = parentsFirst([state(node('c', 'b', 0)), state(node('b', 'a', 0)), state(node('a', undefined))]);
    expect(order.map((s) => s.node.id)).toEqual(['a', 'b', 'c']);
  });

  it('Given siblings at the same depth, when sorted parents first, then they keep their positions', () => {
    const order = parentsFirst([state(node('z', 'a', 1)), state(node('y', 'a', 0)), state(node('a', undefined))]);
    expect(order.map((s) => s.node.id)).toEqual(['a', 'y', 'z']);
  });
});

interface Rig {
  readonly db: TestDatabase;
  readonly workspaceId: string;
  readonly tree: CollectionService;
  readonly saved: SavedRequestService;
  readonly changelog: ChangelogService;
  readonly trash: TrashService;
  readonly tick: (minutes?: number) => void;
}

async function rig(): Promise<Rig> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  let now = new Date('2026-11-28T10:00:00Z').getTime();
  const clock = { now: () => new Date(now) };
  const ids = { next: () => `id${String((n += 1))}` };
  const c = db.connection;
  const nodes = new SqliteNodeRepository(c);
  const contents = new SqliteRequestContentRepository(c);
  const activity = new SqliteActivityLog(c);
  const workspaceId = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(c),
    documents: new SqliteDocumentRepository(c),
    elements: new SqliteElementRepository(c),
    activity,
    clock,
    ids,
  }).create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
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
    changelog,
    tree: new CollectionService({ nodes, activity, clock, ids }),
    saved: new SavedRequestService({ nodes, contents, examples: new SqliteExampleRepository(c), activity, clock, ids }),
    trash: new TrashService({ nodes, trash: new SqliteTrashRepository(c), changelog, clock, ids }),
    tick: (minutes = 1) => {
      now += minutes * 60_000;
    },
  };
}

const count = (r: Rig, sql: string): number => (r.db.connection.prepare(sql).get() as { n: number }).n;

const fail = (action: () => unknown): string => {
  try {
    action();
  } catch (error) {
    if (error instanceof WorkspaceError) return error.code;
  }
  throw new Error('A WorkspaceError was expected.');
};

describe('tracked commands', () => {
  it('Given a command, when it runs tracked, then its entry, undo record and change notice are written with it', async () => {
    const r = await rig();
    const collection = r.changelog.track({ workspaceId: r.workspaceId }, 'Ann', () =>
      r.tree.createCollection(r.workspaceId, 'Orders'),
    );
    r.tick();
    r.changelog.track({ nodeIds: [collection.id] }, 'Ann', () => r.tree.addFolder(collection.id, 'Admin'));
    const entries = r.changelog.list(collection.id);
    expect(entries.map((e) => e.summary)).toEqual(['Created folder "Admin"', 'Created collection "Orders"']);
    expect(entries[0]).toMatchObject({ profileName: 'Ann', collectionId: collection.id, workspaceId: r.workspaceId });
    expect(count(r, 'SELECT count(*) AS n FROM undo_record')).toBe(2);
    expect(count(r, "SELECT count(*) AS n FROM change_notice WHERE entity = 'collection'")).toBe(2);
    r.db.dispose();
  });

  it('Given a command that fails, when it runs tracked, then nothing of it, its entry or its notice is kept', async () => {
    const r = await rig();
    const collection = r.tree.createCollection(r.workspaceId, 'Orders');
    expect(() =>
      r.changelog.track({ nodeIds: [collection.id] }, 'Ann', () => {
        r.tree.addFolder(collection.id, 'Half');
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(r.tree.tree(r.workspaceId).map((x) => x.name)).toEqual(['Orders']);
    expect(count(r, 'SELECT count(*) AS n FROM changelog_entry')).toBe(0);
    expect(count(r, 'SELECT count(*) AS n FROM change_notice')).toBe(0);
    r.db.dispose();
  });

  it('Given a save that changes nothing, when it runs tracked, then no entry is written', async () => {
    const r = await rig();
    const collection = r.tree.createCollection(r.workspaceId, 'Orders');
    const request = r.saved.save({
      parentId: collection.id,
      name: 'List',
      description: '',
      method: 'GET',
      content: '{}',
      createdBy: 'Ann',
    });
    r.tick();
    r.changelog.track({ nodeIds: [request.id] }, 'Ann', () =>
      r.saved.update(request.id, { name: 'List', method: 'GET', content: '{}' }),
    );
    expect(r.changelog.list(collection.id)).toEqual([]);
    r.db.dispose();
  });

  it('Given an element that is not in the workspace, when a command names it, then the command still runs and records what it changed', async () => {
    const r = await rig();
    const collection = r.tree.createCollection(r.workspaceId, 'Orders');
    r.changelog.track({ workspaceId: r.workspaceId, nodeIds: ['ghost', collection.id] }, 'Ann', () =>
      r.tree.addFolder(collection.id, 'Admin'),
    );
    expect(r.changelog.list(collection.id)).toHaveLength(1);
    r.db.dispose();
  });

  it('Given created, changed and deleted elements, when the history is read, then each one is described with its kind, name and fields', async () => {
    const r = await rig();
    const collection = r.changelog.track({ workspaceId: r.workspaceId }, 'Ann', () =>
      r.tree.createCollection(r.workspaceId, 'Orders'),
    );
    const folder = r.changelog.track({ nodeIds: [collection.id] }, 'Ann', () =>
      r.tree.addFolder(collection.id, 'Admin'),
    );
    r.changelog.track({ nodeIds: [folder.id] }, 'Ann', () => r.tree.rename(folder.id, 'Ops'));
    r.changelog.track({ nodeIds: [folder.id] }, 'Ann', () => {
      r.tree.remove(folder.id);
    });
    const kinds = r.changelog.history(collection.id).map((e) => e.changes[0]);
    expect(kinds.map((c) => [c?.kind, c?.name])).toEqual([
      ['deleted', 'Ops'],
      ['changed', 'Ops'],
      ['created', 'Admin'],
      ['created', 'Orders'],
    ]);
    expect(kinds[1]?.fields.map((f) => f.path)).toEqual(['node.name']);
    r.db.dispose();
  });

  it('Given no scope that names a workspace, when a command runs tracked, then it just runs', async () => {
    const r = await rig();
    expect(r.changelog.track({}, 'Ann', () => 7)).toBe(7);
    expect(r.changelog.track({ nodeIds: ['missing'] }, 'Ann', () => 8)).toBe(8);
    r.db.dispose();
  });
});

describe('revert', () => {
  it('Given several changes, when the collection is reverted to an earlier entry, then it has that state and the revert is a new entry', async () => {
    const r = await rig();
    const collection = r.changelog.track({ workspaceId: r.workspaceId }, 'Ann', () =>
      r.tree.createCollection(r.workspaceId, 'Orders'),
    );
    r.tick();
    const request = r.changelog.track({ nodeIds: [collection.id] }, 'Ann', () =>
      r.saved.save({
        parentId: collection.id,
        name: 'List',
        description: '',
        method: 'GET',
        content: '{"v":1}',
        createdBy: 'Ann',
      }),
    );
    r.tick();
    r.changelog.track({ nodeIds: [request.id] }, 'Bob', () =>
      r.saved.update(request.id, { name: 'List all', method: 'POST', content: '{"v":2}' }),
    );
    r.tick();
    r.changelog.track({ nodeIds: [collection.id] }, 'Bob', () => r.tree.addFolder(collection.id, 'Extra'));
    r.tick();
    const target = r.changelog.list(collection.id).find((e) => e.summary.startsWith('Created request'));
    r.changelog.revert(target?.id ?? '', 'Ann');
    const below = r.tree.tree(r.workspaceId).filter((n) => n.parentId === collection.id);
    expect(below.map((n) => n.name)).toEqual(['List']);
    expect(r.saved.read(request.id)).toMatchObject({ content: '{"v":1}', node: { method: 'GET' } });
    const latest = r.changelog.list(collection.id)[0];
    expect(latest).toMatchObject({ profileName: 'Ann', revertedTo: target?.id });
    expect(latest?.summary).toContain('Reverted to');
    expect(r.changelog.list(collection.id)).toHaveLength(5);
    r.db.dispose();
  });

  it('Given a deleted element in the history, when reverting past the deletion, then it comes back with its content', async () => {
    const r = await rig();
    const collection = r.tree.createCollection(r.workspaceId, 'Orders');
    const request = r.changelog.track({ nodeIds: [collection.id] }, 'Ann', () =>
      r.saved.save({
        parentId: collection.id,
        name: 'List',
        description: '',
        method: 'GET',
        content: 'body',
        createdBy: 'Ann',
      }),
    );
    r.tick();
    r.changelog.track({ nodeIds: [request.id] }, 'Ann', () => r.saved.remove(request.id));
    expect(r.saved.read.bind(r.saved, request.id)).toThrow();
    r.tick();
    const created = r.changelog.list(collection.id).find((e) => e.summary.startsWith('Created'));
    r.changelog.revert(created?.id ?? '', 'Ann');
    expect(r.saved.read(request.id).content).toBe('body');
    r.db.dispose();
  });

  it('Given an entry or a collection that is gone, when reverting, then it is refused', async () => {
    const r = await rig();
    expect(
      fail(() => {
        r.changelog.revert('nope', 'Ann');
      }),
    ).toBe('NOT_FOUND');
    const collection = r.changelog.track({ workspaceId: r.workspaceId }, 'Ann', () =>
      r.tree.createCollection(r.workspaceId, 'Orders'),
    );
    r.tick();
    const entry = r.changelog.list(collection.id)[0];
    r.trash.trash(collection.id, 'Ann');
    expect(
      fail(() => {
        r.changelog.revert(entry?.id ?? '', 'Ann');
      }),
    ).toBe('NOT_FOUND');
    r.db.dispose();
  });
});

describe('trash', () => {
  async function withCollection(): Promise<{ r: Rig; collectionId: string; requestId: string }> {
    const r = await rig();
    r.tree.createCollection(r.workspaceId, 'First');
    const b = r.tree.createCollection(r.workspaceId, 'Second');
    r.tree.createCollection(r.workspaceId, 'Third');
    const folder = r.tree.addFolder(b.id, 'Admin');
    const request = r.saved.save({
      parentId: folder.id,
      name: 'List',
      description: '',
      method: 'GET',
      content: 'saved',
      createdBy: 'Ann',
    });
    return { r, collectionId: b.id, requestId: request.id };
  }

  it('Given a deleted collection, when the trash is listed, then it is there with the deletion date and the others close the gap', async () => {
    const { r, collectionId } = await withCollection();
    r.tick();
    const entry = r.trash.trash(collectionId, 'Ann');
    expect(entry).toMatchObject({ name: 'Second', deletedBy: 'Ann', requestCount: 1 });
    expect(r.trash.list(r.workspaceId)).toEqual([entry]);
    const roots = r.tree
      .tree(r.workspaceId)
      .filter((n) => n.parentId === undefined)
      .sort((x, y) => x.position - y.position);
    expect(roots.map((n) => [n.name, n.position])).toEqual([
      ['First', 0],
      ['Third', 1],
    ]);
    expect(r.tree.tree(r.workspaceId).some((n) => n.name === 'Admin')).toBe(false);
    r.db.dispose();
  });

  it('Given a collection in the trash, when it is recovered, then it returns last with its folders and request content and leaves the trash', async () => {
    const { r, collectionId, requestId } = await withCollection();
    const entry = r.trash.trash(collectionId, 'Ann');
    const back = r.trash.recover(entry.id, 'Bob');
    expect(back).toMatchObject({ id: collectionId, name: 'Second', position: 2 });
    expect(r.saved.read(requestId).content).toBe('saved');
    expect(r.trash.list(r.workspaceId)).toEqual([]);
    expect(r.changelog.list(collectionId)[0]?.summary).toBe('Recovered collection "Second"');
    r.db.dispose();
  });

  it('Given a collection in the trash, when it is deleted for good, then nothing remains', async () => {
    const { r, collectionId } = await withCollection();
    const entry = r.trash.trash(collectionId, 'Ann');
    r.trash.deleteForever(entry.id);
    expect(r.trash.list(r.workspaceId)).toEqual([]);
    expect(
      fail(() => {
        r.trash.deleteForever(entry.id);
      }),
    ).toBe('NOT_FOUND');
    expect(fail(() => r.trash.recover(entry.id, 'Ann'))).toBe('NOT_FOUND');
    r.db.dispose();
  });

  it('Given items of different ages, when the trash is purged, then only those older than the retention are removed', async () => {
    const { r, collectionId } = await withCollection();
    r.trash.trash(collectionId, 'Ann');
    r.tick(60 * 24 * 10);
    const another = r.tree.createCollection(r.workspaceId, 'Newer');
    r.trash.trash(another.id, 'Ann');
    r.tick(60 * 24 * 25);
    expect(r.trash.purge()).toBe(1);
    expect(r.trash.list(r.workspaceId).map((e) => e.name)).toEqual(['Newer']);
    expect(r.trash.purge(1)).toBe(1);
    expect(r.trash.list(r.workspaceId)).toEqual([]);
    r.db.dispose();
  });

  it('Given something that is not a collection or does not exist, when it is trashed, then it is refused', async () => {
    const { r, requestId } = await withCollection();
    expect(fail(() => r.trash.trash(requestId, 'Ann'))).toBe('INVALID_PARENT');
    expect(fail(() => r.trash.trash('missing', 'Ann'))).toBe('NOT_FOUND');
    r.db.dispose();
  });

  it('Given a damaged trash item without its collection, when it is recovered, then it is refused and nothing changes', async () => {
    const { r } = await withCollection();
    r.db.connection
      .prepare(
        "INSERT INTO trash_item (id, workspace_id, collection_id, name, deleted_at, deleted_by, states) VALUES ('t', ?, 'gone', 'X', '2026-11-28T10:00:00.000Z', 'Ann', '[]')",
      )
      .run(r.workspaceId);
    expect(fail(() => r.trash.recover('t', 'Ann'))).toBe('NOT_FOUND');
    expect(r.trash.list(r.workspaceId)).toHaveLength(1);
    r.db.dispose();
  });
});
