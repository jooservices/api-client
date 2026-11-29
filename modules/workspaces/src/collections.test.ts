import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  COLLECTION_STATUSES,
  CollectionService,
  MAX_TAGS,
  MAX_TAG_LENGTH,
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteNodeRepository,
  SqliteWorkspaceRepository,
  WorkspaceError,
  WorkspaceService,
  childrenOf,
  cleanNodeName,
  descendantsOf,
  isCollectionStatus,
  isWithin,
  mayHold,
  normaliseTags,
  planMove,
  renumber,
  sortedIds,
  workspaceMigrations,
  type TreeNode,
  type WorkspaceErrorCode,
} from './index.js';

const pick = (value: TreeNode | undefined): TreeNode => {
  if (value === undefined) throw new Error('A node was expected.');
  return value;
};

const code = (action: () => unknown): WorkspaceErrorCode => {
  try {
    action();
  } catch (error) {
    if (error instanceof WorkspaceError) return error.code;
  }
  throw new Error('A WorkspaceError was expected.');
};

const node = (
  id: string,
  parentId: string | undefined,
  kind: TreeNode['kind'],
  position: number,
  name = id,
): TreeNode => ({
  id,
  workspaceId: 'w',
  parentId,
  kind,
  name,
  position,
  description: '',
  tags: [],
  status: 'draft',
  method: kind === 'request' ? 'GET' : undefined,
  protocol: kind === 'request' ? 'http' : undefined,
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
});

/** c1 { f1 { r1, r2 }, r3 }, c2 { }. */
const SAMPLE: TreeNode[] = [
  node('c1', undefined, 'collection', 0),
  node('c2', undefined, 'collection', 1),
  node('f1', 'c1', 'folder', 0),
  node('r3', 'c1', 'request', 1),
  node('r1', 'f1', 'request', 0),
  node('r2', 'f1', 'request', 1),
];

describe('tree rules', () => {
  it('Given a tree, when the children of a node are read, then they come in their explicit order', () => {
    const shuffled = [SAMPLE[3], SAMPLE[2]] as TreeNode[];
    expect(childrenOf(shuffled, 'c1').map((n) => n.id)).toEqual(['f1', 'r3']);
    expect(childrenOf(SAMPLE, undefined).map((n) => n.id)).toEqual(['c1', 'c2']);
  });

  it('Given a node, when asked whether another lies within it, then the node itself and every descendant count', () => {
    expect(isWithin(SAMPLE, 'c1', 'r1')).toBe(true);
    expect(isWithin(SAMPLE, 'f1', 'f1')).toBe(true);
    expect(isWithin(SAMPLE, 'f1', 'r3')).toBe(false);
    expect(isWithin(SAMPLE, 'c2', 'r1')).toBe(false);
  });

  it('Given kinds, when a parent is asked to hold them, then collections are roots and requests hold nothing', () => {
    const [c1, , f1, r3] = SAMPLE as [TreeNode, TreeNode, TreeNode, TreeNode];
    expect(mayHold(undefined, 'collection')).toBe(true);
    expect(mayHold(undefined, 'folder')).toBe(false);
    expect(mayHold(c1, 'folder') && mayHold(f1, 'request')).toBe(true);
    expect(mayHold(c1, 'collection')).toBe(false);
    expect(mayHold(r3, 'request')).toBe(false);
  });

  it('Given a move inside a level, when planned, then only that level is renumbered with no gap', () => {
    expect(planMove(SAMPLE, 'r3', 'c1', 0)).toEqual([
      { id: 'r3', parentId: 'c1', position: 0 },
      { id: 'f1', parentId: 'c1', position: 1 },
    ]);
  });

  it('Given a move to another collection, when planned, then both levels are renumbered and an index past the end appends', () => {
    expect(planMove(SAMPLE, 'r1', 'c2', 99)).toEqual([
      { id: 'r1', parentId: 'c2', position: 0 },
      { id: 'r2', parentId: 'f1', position: 0 },
    ]);
    expect(planMove(SAMPLE, 'r3', 'f1', -5)[0]).toEqual({ id: 'r3', parentId: 'f1', position: 0 });
  });

  it('Given impossible moves, when planned, then they are refused: unknown ids, into itself, into a descendant, wrong parent kind', () => {
    expect(code(() => planMove(SAMPLE, 'nope', 'c1', 0))).toBe('NOT_FOUND');
    expect(code(() => planMove(SAMPLE, 'r1', 'nope', 0))).toBe('NOT_FOUND');
    expect(code(() => planMove(SAMPLE, 'f1', 'f1', 0))).toBe('CYCLE');
    expect(code(() => planMove(SAMPLE, 'c1', 'f1', 0))).toBe('INVALID_PARENT');
    expect(code(() => planMove(SAMPLE, 'r1', undefined, 0))).toBe('INVALID_PARENT');
    expect(code(() => planMove(SAMPLE, 'r1', 'r3', 0))).toBe('INVALID_PARENT');
    const nested = [...SAMPLE, node('f2', 'f1', 'folder', 2)];
    expect(code(() => planMove(nested, 'f1', 'f2', 0))).toBe('CYCLE');
  });

  it('Given sort keys, when children are sorted, then names ignore case and requests sort by method', () => {
    const level = [
      node('a', 'c1', 'request', 0, 'beta'),
      node('b', 'c1', 'request', 1, 'Alpha'),
      node('c', 'c1', 'folder', 2, 'gamma'),
    ];
    const [first, second, third] = level;
    const post = { ...pick(first), method: 'POST' };
    expect(sortedIds(level, 'name')).toEqual(['b', 'a', 'c']);
    expect(sortedIds([post, pick(second), pick(third)], 'method')).toEqual(['b', 'a', 'c']);
    expect(sortedIds([pick(first), { ...pick(second), method: 'GET' }], 'method')).toEqual(['a', 'b']);
  });

  it('Given ids, when renumbered, then positions run from 0', () => {
    expect(renumber(['x', 'y'], 'p')).toEqual([
      { id: 'x', parentId: 'p', position: 0 },
      { id: 'y', parentId: 'p', position: 1 },
    ]);
  });

  it('Given a node, when its descendants are listed, then parents come before children in order', () => {
    expect(descendantsOf(SAMPLE, 'c1').map((n) => n.id)).toEqual(['f1', 'r1', 'r2', 'r3']);
    expect(descendantsOf(SAMPLE, 'c2')).toEqual([]);
  });

  it('Given names, when cleaned, then they are trimmed and the empty and the too long are refused', () => {
    expect(cleanNodeName('  A  ', 5)).toBe('A');
    expect(code(() => cleanNodeName('  ', 5))).toBe('NAME_REQUIRED');
    expect(code(() => cleanNodeName('abcdef', 5))).toBe('NAME_TOO_LONG');
  });
});

interface Fixture {
  readonly service: CollectionService;
  readonly db: TestDatabase;
  readonly workspaceId: string;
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
  const workspaces = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(db.connection),
    documents: new SqliteDocumentRepository(db.connection),
    elements: new SqliteElementRepository(db.connection),
    activity: new SqliteActivityLog(db.connection),
    clock,
    ids,
  });
  const workspaceId = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
  const service = new CollectionService({
    nodes: new SqliteNodeRepository(db.connection),
    activity: new SqliteActivityLog(db.connection),
    clock,
    ids,
  });
  return { service, db, workspaceId };
}

const names = (service: CollectionService, workspaceId: string, parentId: string | undefined): string[] =>
  childrenOf(service.tree(workspaceId), parentId).map((n) => n.name);

describe('collection use cases', () => {
  it('Given a workspace, when a collection is created, then it is a root with the name, an explicit position and the draft status', async () => {
    const { service, workspaceId, db } = await setup();
    const first = service.createCollection(workspaceId, '  Orders ');
    const second = service.createCollection(workspaceId, 'Users');
    expect(first).toMatchObject({
      kind: 'collection',
      name: 'Orders',
      position: 0,
      parentId: undefined,
      status: 'draft',
    });
    expect(second.position).toBe(1);
    expect(code(() => service.createCollection(workspaceId, ' '))).toBe('NAME_REQUIRED');
    db.dispose();
  });

  it('Given a collection, when folders and requests are added, then they nest to any depth and requests hold nothing', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    let parent = c.id;
    for (let depth = 0; depth < 12; depth += 1) parent = service.addFolder(parent, `f${String(depth)}`).id;
    const request = service.addRequest(parent, 'Get orders');
    expect(request).toMatchObject({ kind: 'request', method: 'GET', protocol: 'http' });
    expect(service.addRequest(parent, 'Create', 'POST').method).toBe('POST');
    expect(code(() => service.addFolder(request.id, 'no'))).toBe('INVALID_PARENT');
    expect(code(() => service.addFolder('missing', 'no'))).toBe('NOT_FOUND');
    expect(service.overview(c.id)).toMatchObject({ requestCount: 2, folderCount: 12, recentRuns: [] });
    db.dispose();
  });

  it('Given a node, when it is renamed and described, then the change is saved with a new modification time', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    expect(service.rename(c.id, ' D ').name).toBe('D');
    expect(service.setDescription(c.id, 'About').description).toBe('About');
    expect(service.overview(c.id).node).toMatchObject({ name: 'D', description: 'About' });
    expect(code(() => service.rename(c.id, ''))).toBe('NAME_REQUIRED');
    expect(code(() => service.rename('missing', 'x'))).toBe('NOT_FOUND');
    db.dispose();
  });

  it('Given a collection with content, when an item is deleted, then everything below goes and the level closes the gap', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    const a = service.addFolder(c.id, 'A');
    service.addRequest(a.id, 'inside');
    service.addRequest(c.id, 'B');
    service.addRequest(c.id, 'C2');
    service.remove(a.id);
    expect(
      service
        .tree(workspaceId)
        .map((n) => n.name)
        .sort(),
    ).toEqual(['B', 'C', 'C2']);
    expect(childrenOf(service.tree(workspaceId), c.id).map((n) => [n.name, n.position])).toEqual([
      ['B', 0],
      ['C2', 1],
    ]);
    service.remove(c.id);
    expect(service.tree(workspaceId)).toEqual([]);
    expect(
      code(() => {
        service.remove('missing');
      }),
    ).toBe('NOT_FOUND');
    db.dispose();
  });

  it('Given a collection, when it is duplicated, then the whole subtree is copied with new ids right after the original', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    service.createCollection(workspaceId, 'Z');
    const f = service.addFolder(c.id, 'F');
    service.addRequest(f.id, 'R');
    const copy = service.duplicate(c.id);
    expect(copy.name).toBe('C copy');
    expect(copy.id).not.toBe(c.id);
    expect(names(service, workspaceId, undefined)).toEqual(['C', 'C copy', 'Z']);
    expect(names(service, workspaceId, copy.id)).toEqual(['F']);
    const copiedFolder = pick(childrenOf(service.tree(workspaceId), copy.id)[0]);
    expect(copiedFolder.id).not.toBe(f.id);
    expect(names(service, workspaceId, copiedFolder.id)).toEqual(['R']);
    expect(service.duplicate(c.id).name).toBe('C copy 2');
    expect(code(() => service.duplicate('missing'))).toBe('NOT_FOUND');
    db.dispose();
  });

  it('Given a drag and drop, when an item moves across collections, then its id is kept and both levels are renumbered in one transaction', async () => {
    const { service, workspaceId, db } = await setup();
    const a = service.createCollection(workspaceId, 'A');
    const b = service.createCollection(workspaceId, 'B');
    const r1 = service.addRequest(a.id, 'r1');
    service.addRequest(a.id, 'r2');
    service.addRequest(b.id, 'r3');
    service.move(r1.id, b.id, 0);
    expect(names(service, workspaceId, a.id)).toEqual(['r2']);
    expect(names(service, workspaceId, b.id)).toEqual(['r1', 'r3']);
    expect(service.tree(workspaceId).find((n) => n.name === 'r1')?.id).toBe(r1.id);
    expect(childrenOf(service.tree(workspaceId), a.id).map((n) => n.position)).toEqual([0]);
    expect(
      code(() => {
        service.move(a.id, a.id, 0);
      }),
    ).toBe('INVALID_PARENT');
    expect(
      code(() => {
        service.move('missing', a.id, 0);
      }),
    ).toBe('NOT_FOUND');
    db.dispose();
  });

  it('Given a failure in the middle of a move, when it happens, then no placement is applied', async () => {
    const { service, workspaceId, db } = await setup();
    const a = service.createCollection(workspaceId, 'A');
    const r = service.addRequest(a.id, 'r');
    const repository = new SqliteNodeRepository(db.connection);
    expect(() => {
      repository.place([
        { id: r.id, parentId: a.id, position: 5 },
        { id: r.id, parentId: 'does-not-exist', position: 0 },
      ]);
    }).toThrow();
    expect(repository.find(r.id)?.position).toBe(0);
    db.dispose();
  });

  it('Given children, when sorted by name or by method, then the explicit order changes to match', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    service.addRequest(c.id, 'b', 'POST');
    service.addRequest(c.id, 'a', 'GET');
    service.addFolder(c.id, 'folder');
    service.sortChildren(workspaceId, c.id, 'name');
    expect(names(service, workspaceId, c.id)).toEqual(['a', 'b', 'folder']);
    service.sortChildren(workspaceId, c.id, 'method');
    expect(names(service, workspaceId, c.id)).toEqual(['a', 'b', 'folder']);
    service.createCollection(workspaceId, 'A');
    service.sortChildren(workspaceId, undefined, 'name');
    expect(names(service, workspaceId, undefined)).toEqual(['A', 'C']);
    db.dispose();
  });

  it('Given tree changes, when the workspace activity is read, then each change is recorded', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    service.duplicate(c.id);
    service.remove(c.id);
    const texts = new SqliteActivityLog(db.connection).recent(workspaceId, 10).map((a) => a.text);
    expect(texts).toEqual(
      expect.arrayContaining(['Created collection "C"', 'Duplicated collection "C"', 'Deleted collection "C"']),
    );
    db.dispose();
  });

  it('Given a deleted workspace, when its tree is read, then the nodes are gone with it', async () => {
    const { service, workspaceId, db } = await setup();
    service.createCollection(workspaceId, 'C');
    db.connection.prepare('DELETE FROM workspace WHERE id = ?').run(workspaceId);
    expect(service.tree(workspaceId)).toEqual([]);
    db.dispose();
  });
});

describe('tags and status of collections', () => {
  it('Given free text tags, when normalised, then they are trimmed, spaces collapsed, empty ones dropped and duplicates removed ignoring case', () => {
    expect(normaliseTags(['  Payments ', 'payments', '', 'v2   beta', 'V2 BETA', 'Ops'])).toEqual([
      'Payments',
      'v2 beta',
      'Ops',
    ]);
    expect(normaliseTags([])).toEqual([]);
  });

  it('Given a tag that is too long or too many tags, when normalised, then they are refused', () => {
    expect(code(() => normaliseTags(['x'.repeat(MAX_TAG_LENGTH + 1)]))).toBe('INVALID_TAG');
    expect(normaliseTags(['x'.repeat(MAX_TAG_LENGTH)])).toHaveLength(1);
    const many = Array.from({ length: MAX_TAGS + 1 }, (_, n) => `t${String(n)}`);
    expect(code(() => normaliseTags(many))).toBe('INVALID_TAG');
    expect(normaliseTags(many.slice(0, MAX_TAGS))).toHaveLength(MAX_TAGS);
  });

  it('Given the statuses, when checked, then only the four known values are accepted', () => {
    expect(COLLECTION_STATUSES.every((status) => isCollectionStatus(status))).toBe(true);
    expect(isCollectionStatus('Stable')).toBe(false);
    expect(isCollectionStatus('')).toBe(false);
  });

  it('Given a collection, when tags are set and removed, then they are stored normalised and read back', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    expect(service.setTags(c.id, [' Payments', 'payments', 'ops']).tags).toEqual(['Payments', 'ops']);
    expect(pick(service.tree(workspaceId).find((n) => n.id === c.id)).tags).toEqual(['Payments', 'ops']);
    expect(service.setTags(c.id, ['ops']).tags).toEqual(['ops']);
    expect(service.setTags(c.id, []).tags).toEqual([]);
    db.dispose();
  });

  it('Given a collection, when the status is set, then it is stored and an unknown status is refused', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    expect(c.status).toBe('draft');
    expect(service.setStatus(c.id, 'in-review').status).toBe('in-review');
    expect(service.overview(c.id).node.status).toBe('in-review');
    expect(code(() => service.setStatus(c.id, 'finished'))).toBe('INVALID_STATUS');
    expect(service.overview(c.id).node.status).toBe('in-review');
    db.dispose();
  });

  it('Given a folder, a request or an unknown id, when tags or status are set, then it is refused', async () => {
    const { service, workspaceId, db } = await setup();
    const c = service.createCollection(workspaceId, 'C');
    const folder = service.addFolder(c.id, 'F');
    const request = service.addRequest(c.id, 'R');
    expect(code(() => service.setTags(folder.id, ['a']))).toBe('INVALID_KIND');
    expect(code(() => service.setStatus(request.id, 'stable'))).toBe('INVALID_KIND');
    expect(code(() => service.setTags('nope', ['a']))).toBe('NOT_FOUND');
    db.dispose();
  });
});
