import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  HOME_ELEMENT_LIMIT,
  HOME_RUN_LIMIT,
  HomeService,
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteNodeRepository,
  SqliteRecentElements,
  SqliteWorkspaceRepository,
  WorkspaceService,
  workspaceMigrations,
  type AttentionItem,
  type HomeProvider,
  type RunSummary,
  type TreeNode,
} from './index.js';

interface Fixture {
  readonly db: TestDatabase;
  readonly workspaces: WorkspaceService;
  readonly nodes: SqliteNodeRepository;
  readonly recent: SqliteRecentElements;
}

async function setup(): Promise<Fixture> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  for (const id of ['p1', 'p2']) {
    db.connection
      .prepare('INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, ?, 0, ?)')
      .run(id, id, '2026-01-01T00:00:00.000Z');
  }
  let n = 0;
  const workspaces = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(db.connection),
    documents: new SqliteDocumentRepository(db.connection),
    elements: new SqliteElementRepository(db.connection),
    activity: new SqliteActivityLog(db.connection),
    clock: { now: () => new Date('2026-11-28T10:00:00Z') },
    ids: { next: () => `id${String((n += 1))}` },
  });
  return {
    db,
    workspaces,
    nodes: new SqliteNodeRepository(db.connection),
    recent: new SqliteRecentElements(db.connection),
  };
}

const node = (id: string, workspaceId: string, kind: TreeNode['kind'], modifiedAt: string): TreeNode => ({
  id,
  workspaceId,
  parentId: undefined,
  kind,
  name: `name-${id}`,
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  method: kind === 'request' ? 'POST' : undefined,
  protocol: kind === 'request' ? 'http' : undefined,
  createdAt: modifiedAt,
  modifiedAt,
});

const at = (minute: number): string => `2026-11-28T10:${String(minute).padStart(2, '0')}:00.000Z`;

describe('recent elements', () => {
  it('Given elements changed at different times, when the recent ones are asked, then the newest come first and ties break by id', async () => {
    const { db, workspaces, nodes, recent } = await setup();
    const w = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
    nodes.insert(node('a', w, 'collection', at(1)));
    nodes.insert(node('b', w, 'request', at(3)));
    nodes.insert(node('c', w, 'request', at(3)));
    nodes.insert(node('d', w, 'collection', at(2)));
    expect(recent.recent('p1', 10).map((e) => e.id)).toEqual(['c', 'b', 'd', 'a']);
    db.dispose();
  });

  it('Given more elements than the limit, when the recent ones are asked, then only that many are returned', async () => {
    const { db, workspaces, nodes, recent } = await setup();
    const w = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
    for (let minute = 0; minute < HOME_ELEMENT_LIMIT + 5; minute += 1) {
      nodes.insert(node(`n${String(minute)}`, w, 'request', at(minute)));
    }
    const found = recent.recent('p1', HOME_ELEMENT_LIMIT);
    expect(found).toHaveLength(HOME_ELEMENT_LIMIT);
    expect(found[0]?.id).toBe(`n${String(HOME_ELEMENT_LIMIT + 4)}`);
    db.dispose();
  });

  it('Given folders and the elements of another profile, when the recent ones are asked, then neither appears', async () => {
    const { db, workspaces, nodes, recent } = await setup();
    const mine = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
    const theirs = workspaces.create('p2', { name: 'Beta', description: '', template: 'blank' }).id;
    nodes.insert(node('mine', mine, 'request', at(1)));
    nodes.insert(node('folder', mine, 'folder', at(5)));
    nodes.insert(node('theirs', theirs, 'request', at(9)));
    expect(recent.recent('p1', 10)).toEqual([
      {
        id: 'mine',
        name: 'name-mine',
        kind: 'request',
        method: 'POST',
        workspaceId: mine,
        workspaceName: 'Alpha',
        modifiedAt: at(1),
      },
    ]);
    db.dispose();
  });

  it('Given a collection, when it is listed, then it has no method', async () => {
    const { db, workspaces, nodes, recent } = await setup();
    const w = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
    nodes.insert(node('c', w, 'collection', at(1)));
    expect(recent.recent('p1', 10)[0]?.method).toBeUndefined();
    db.dispose();
  });

  it('Given the recent query, when its plan is read, then it walks the modification-time index and not a full sort', async () => {
    const { db } = await setup();
    const plan = db.connection
      .prepare(
        `EXPLAIN QUERY PLAN SELECT n.id FROM collection_node n INDEXED BY collection_node_recent JOIN workspace w ON w.id = n.workspace_id
         WHERE w.profile_id = 'p1' AND n.kind IN ('collection', 'request') ORDER BY n.modified_at DESC, n.id DESC LIMIT 10`,
      )
      .all() as { detail: string }[];
    expect(plan.map((row) => row.detail).join(' | ')).toContain('collection_node_recent');
    expect(plan.some((row) => row.detail.includes('TEMP B-TREE'))).toBe(false);
    db.dispose();
  });
});

const run = (id: string, minute: number): RunSummary => ({ id, name: id, at: at(minute), passed: 3, failed: 1 });
const item = (id: string, kind: AttentionItem['kind']): AttentionItem => ({
  id,
  kind,
  text: `Needs ${id}`,
  link: `app://${id}`,
});

describe('Home page', () => {
  it('Given elements and workspaces, when Home is built, then it lists the recent elements and workspaces and nothing else without providers', async () => {
    const { db, workspaces, nodes, recent } = await setup();
    const w = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
    nodes.insert(node('r', w, 'request', at(1)));
    const view = new HomeService({ elements: recent, workspaces, providers: [] }).view('p1');
    expect(view.elements.map((e) => e.id)).toEqual(['r']);
    expect(view.workspaces.map((x) => x.name)).toEqual(['Alpha']);
    expect(view.runs).toEqual([]);
    expect(view.attention).toEqual([]);
    db.dispose();
  });

  it('Given providers with runs, when Home is built, then the runs of every provider come newest first and are limited', async () => {
    const { db, workspaces, recent } = await setup();
    const first: HomeProvider = {
      runs: () => [run('r1', 1), run('r2', 4), run('r3', 2)],
      attention: () => [],
    };
    const second: HomeProvider = {
      runs: () => [run('r4', 5), run('r5', 3), run('r6', 6)],
      attention: () => [],
    };
    const view = new HomeService({ elements: recent, workspaces, providers: [first, second] }).view('p1');
    expect(view.runs.map((r) => r.id)).toEqual(['r6', 'r4', 'r2', 'r5', 'r3']);
    expect(view.runs).toHaveLength(HOME_RUN_LIMIT);
    db.dispose();
  });

  it('Given failed scheduled runs, stopped mocks and folder-sync conflicts, when Home is built, then Needs your attention lists every one with its link', async () => {
    const { db, workspaces, recent } = await setup();
    const scheduler: HomeProvider = { runs: () => [], attention: () => [item('nightly', 'scheduled-run')] };
    const others: HomeProvider = {
      runs: () => [],
      attention: () => [item('orders-mock', 'mock'), item('git-sync', 'folder-sync')],
    };
    const view = new HomeService({ elements: recent, workspaces, providers: [scheduler, others] }).view('p1');
    expect(view.attention.map((a) => [a.kind, a.link])).toEqual([
      ['scheduled-run', 'app://nightly'],
      ['mock', 'app://orders-mock'],
      ['folder-sync', 'app://git-sync'],
    ]);
    db.dispose();
  });
});
