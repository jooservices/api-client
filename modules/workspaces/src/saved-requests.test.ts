import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  CollectionService,
  SavedRequestService,
  SqliteActivityLog,
  SqliteExampleRepository,
  SqliteNodeRepository,
  SqliteRequestContentRepository,
  SqliteWorkspaceRepository,
  SqliteDocumentRepository,
  SqliteElementRepository,
  WorkspaceError,
  WorkspaceService,
  childrenOf,
  workspaceMigrations,
  type WorkspaceErrorCode,
} from './index.js';

const code = (action: () => unknown): WorkspaceErrorCode => {
  try {
    action();
  } catch (error) {
    if (error instanceof WorkspaceError) return error.code;
  }
  throw new Error('A WorkspaceError was expected.');
};

interface Fixture {
  readonly collections: CollectionService;
  readonly saved: SavedRequestService;
  readonly db: TestDatabase;
  readonly workspaceId: string;
  readonly otherWorkspaceId: string;
}

async function setup(): Promise<Fixture> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  const clock = { now: () => new Date('2026-11-28T10:00:00Z') };
  const ids = { next: () => `id${String((n += 1))}` };
  const activity = new SqliteActivityLog(db.connection);
  const workspaces = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(db.connection),
    documents: new SqliteDocumentRepository(db.connection),
    elements: new SqliteElementRepository(db.connection),
    activity,
    clock,
    ids,
  });
  const workspaceId = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
  const otherWorkspaceId = workspaces.create('p1', { name: 'Beta', description: '', template: 'blank' }).id;
  const nodes = new SqliteNodeRepository(db.connection);
  return {
    collections: new CollectionService({ nodes, activity, clock, ids }),
    saved: new SavedRequestService({
      nodes,
      contents: new SqliteRequestContentRepository(db.connection),
      examples: new SqliteExampleRepository(db.connection),
      activity,
      clock,
      ids,
    }),
    db,
    workspaceId,
    otherWorkspaceId,
  };
}

const level = (f: Fixture, parentId: string | undefined, workspaceId = f.workspaceId): string[] =>
  childrenOf(f.collections.tree(workspaceId), parentId).map((node) => node.name);

const input = (parentId: string, name: string, content = '{"a":1}') => ({
  parentId,
  name,
  description: 'About it',
  method: 'POST',
  content,
  createdBy: 'Ann',
});

describe('saving a request', () => {
  it('Given a collection or folder, when a request is saved, then it is added at the end with its method and content', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const folder = f.collections.addFolder(c.id, 'F');
    f.collections.addRequest(folder.id, 'first');
    const node = f.saved.save(input(folder.id, ' Orders '));
    expect(node).toMatchObject({
      name: 'Orders',
      kind: 'request',
      method: 'POST',
      position: 1,
      description: 'About it',
    });
    expect(f.saved.read(node.id)).toMatchObject({ content: '{"a":1}', createdBy: 'Ann' });
    f.db.dispose();
  });

  it('Given a target that cannot hold a request, when saving, then it is refused: a missing target, another request, a blank name', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const request = f.collections.addRequest(c.id, 'r');
    expect(code(() => f.saved.save(input('nope', 'x')))).toBe('NOT_FOUND');
    expect(code(() => f.saved.save(input(request.id, 'x')))).toBe('INVALID_PARENT');
    expect(code(() => f.saved.save(input(c.id, '  ')))).toBe('NAME_REQUIRED');
    f.db.dispose();
  });

  it('Given a saved request, when it is updated, then name, method and content change, the creator stays and the time moves', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const node = f.saved.save(input(c.id, 'Orders'));
    const updated = f.saved.update(node.id, { name: 'Orders v2', method: 'PUT', content: '{"b":2}' });
    expect(updated).toMatchObject({ name: 'Orders v2', method: 'PUT' });
    expect(f.saved.read(node.id)).toMatchObject({
      content: '{"b":2}',
      createdBy: 'Ann',
      node: { name: 'Orders v2', method: 'PUT' },
    });
    f.db.dispose();
  });

  it('Given a request that was only added to the tree, when it is read or updated, then it has no content until the first update and then no known creator', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const added = f.collections.addRequest(c.id, 'bare');
    expect(f.saved.read(added.id)).toMatchObject({ content: undefined, createdBy: undefined });
    f.saved.update(added.id, { name: 'bare', method: 'GET', content: '{}' });
    expect(f.saved.read(added.id)).toMatchObject({ content: '{}', createdBy: '' });
    f.db.dispose();
  });

  it('Given something that is not a request or does not exist, when read or updated, then it is refused', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    expect(code(() => f.saved.read(c.id))).toBe('INVALID_PARENT');
    expect(code(() => f.saved.update('nope', { name: 'x', method: 'GET', content: '{}' }))).toBe('NOT_FOUND');
    f.db.dispose();
  });
});

describe('copying and pasting', () => {
  it('Given a request, when it is pasted into another folder, then a copy with its content is added at the end under the same name', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const a = f.collections.addFolder(c.id, 'A');
    const b = f.collections.addFolder(c.id, 'B');
    const request = f.saved.save(input(a.id, 'Orders'));
    const [copy] = f.saved.copy([request.id], b.id, false);
    expect(copy).toMatchObject({ name: 'Orders', parentId: b.id, position: 0 });
    expect(f.saved.read(String(copy?.id)).content).toBe('{"a":1}');
    expect(level(f, a.id)).toEqual(['Orders']);
    f.db.dispose();
  });

  it('Given a taken name or Paste as copy, when pasting, then the name becomes "Name copy" and then "Name copy 2"', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const request = f.saved.save(input(c.id, 'Orders'));
    f.saved.copy([request.id], c.id, false);
    f.saved.copy([request.id], c.id, true);
    expect(level(f, c.id)).toEqual(['Orders', 'Orders copy', 'Orders copy 2']);
    f.db.dispose();
  });

  it('Given a folder with children and several elements, when pasted, then every subtree is copied with new ids and the order', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const folder = f.collections.addFolder(c.id, 'Folder');
    f.saved.save(input(folder.id, 'one'));
    f.saved.save(input(folder.id, 'two'));
    const target = f.collections.createCollection(f.workspaceId, 'Target');
    const loose = f.saved.save(input(c.id, 'loose'));
    const copies = f.saved.copy([folder.id, loose.id], target.id, false);
    expect(copies.map((copy) => copy.name)).toEqual(['Folder', 'loose']);
    expect(level(f, target.id)).toEqual(['Folder', 'loose']);
    expect(level(f, copies[0]?.id)).toEqual(['one', 'two']);
    f.db.dispose();
  });

  it('Given another workspace, when elements are pasted there, then they belong to it', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const request = f.saved.save(input(c.id, 'Orders'));
    const other = f.collections.createCollection(f.otherWorkspaceId, 'Other');
    const [copy] = f.saved.copy([request.id], other.id, false);
    expect(copy?.workspaceId).toBe(f.otherWorkspaceId);
    f.db.dispose();
  });

  it('Given impossible pastes, when tried, then they are refused: into a request, into itself, a collection into a folder, unknown ids', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const folder = f.collections.addFolder(c.id, 'F');
    const inner = f.collections.addFolder(folder.id, 'Inner');
    const request = f.saved.save(input(c.id, 'r'));
    expect(code(() => f.saved.copy([folder.id], request.id, false))).toBe('INVALID_PARENT');
    expect(code(() => f.saved.copy([folder.id], inner.id, false))).toBe('CYCLE');
    expect(code(() => f.saved.copy([c.id], folder.id, false))).toBe('INVALID_PARENT');
    expect(code(() => f.saved.copy(['nope'], c.id, false))).toBe('NOT_FOUND');
    expect(code(() => f.saved.copy([request.id], 'nope', false))).toBe('NOT_FOUND');
    f.db.dispose();
  });
});

describe('deleting with undo', () => {
  it('Given a request in the middle of a level, when deleted and undone, then it returns at the same place with its content', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    f.saved.save(input(c.id, 'a'));
    const middle = f.saved.save(input(c.id, 'b', '{"keep":true}'));
    f.saved.save(input(c.id, 'c'));
    const removed = f.saved.remove(middle.id);
    expect(removed).toMatchObject({ id: middle.id, name: 'b' });
    expect(level(f, c.id)).toEqual(['a', 'c']);
    const restored = f.saved.undo(removed.token);
    expect(restored.id).toBe(middle.id);
    expect(level(f, c.id)).toEqual(['a', 'b', 'c']);
    expect(f.saved.read(middle.id).content).toBe('{"keep":true}');
    f.db.dispose();
  });

  it('Given a folder with children, when deleted and undone, then the children come back with their order and content', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const folder = f.collections.addFolder(c.id, 'F');
    const one = f.saved.save(input(folder.id, 'one', '{"n":1}'));
    f.saved.save(input(folder.id, 'two'));
    f.collections.addRequest(folder.id, 'bare');
    const removed = f.saved.remove(folder.id);
    expect(level(f, c.id)).toEqual([]);
    f.saved.undo(removed.token);
    expect(level(f, folder.id)).toEqual(['one', 'two', 'bare']);
    expect(f.saved.read(one.id).content).toBe('{"n":1}');
    f.db.dispose();
  });

  it('Given a collection, when deleted and undone, then it returns as a root', async () => {
    const f = await setup();
    const first = f.collections.createCollection(f.workspaceId, 'First');
    f.collections.createCollection(f.workspaceId, 'Second');
    const removed = f.saved.remove(first.id);
    f.saved.undo(removed.token);
    expect(level(f, undefined)).toEqual(['First', 'Second']);
    f.db.dispose();
  });

  it('Given an undo twice, an unknown token or a place that is gone, when undone, then it is refused', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const folder = f.collections.addFolder(c.id, 'F');
    const request = f.saved.save(input(folder.id, 'r'));
    const removedRequest = f.saved.remove(request.id);
    f.saved.remove(folder.id);
    expect(code(() => f.saved.undo(removedRequest.token))).toBe('NOT_FOUND');
    expect(code(() => f.saved.undo('nope'))).toBe('NOT_FOUND');
    expect(code(() => f.saved.remove('nope'))).toBe('NOT_FOUND');
    f.db.dispose();
  });

  it('Given more deletes than the undo limit, when the oldest is undone, then it is no longer available', async () => {
    const f = await setup();
    const c = f.collections.createCollection(f.workspaceId, 'C');
    const tokens: string[] = [];
    for (let n = 0; n < 22; n += 1) tokens.push(f.saved.remove(f.saved.save(input(c.id, `r${String(n)}`)).id).token);
    expect(code(() => f.saved.undo(tokens[0] ?? ''))).toBe('NOT_FOUND');
    expect(f.saved.undo(tokens[21] ?? '').name).toBe('r21');
    f.db.dispose();
  });
});
