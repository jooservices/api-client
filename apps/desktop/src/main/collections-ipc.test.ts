import { Router } from '@api-client/ipc';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import {
  CollectionService,
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteNodeRepository,
  SqliteWorkspaceRepository,
  WorkspaceService,
  workspaceMigrations,
} from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { registerCollectionChannels } from './collections-ipc.js';

interface Harness {
  readonly db: TestDatabase;
  readonly workspaceId: string;
  /** The inner answer of a call: the value on success, otherwise the refusal. */
  call(channel: string, request: unknown): Promise<{ ok: boolean; value?: unknown; code?: string }>;
}

async function harness(): Promise<Harness> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  const clock = { now: () => new Date('2026-11-28T10:00:00Z') };
  const ids = { next: () => `id${String((n += 1))}` };
  const workspaceId = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(db.connection),
    documents: new SqliteDocumentRepository(db.connection),
    elements: new SqliteElementRepository(db.connection),
    activity: new SqliteActivityLog(db.connection),
    clock,
    ids,
  }).create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerCollectionChannels(
    router,
    new CollectionService({
      nodes: new SqliteNodeRepository(db.connection),
      activity: new SqliteActivityLog(db.connection),
      clock,
      ids,
    }),
  );
  return {
    db,
    workspaceId,
    call: async (channel, request) => {
      const reply = (await router.handle(channel, 'app://bundle/', request)) as { ok: true; value: never };
      return reply.value;
    },
  };
}

const idOf = (answer: { value?: unknown }): string => (answer.value as { id: string }).id;

describe('collection channels', () => {
  it('Given a workspace, when a collection is created and the tree is asked, then the node is listed', async () => {
    const h = await harness();
    const created = await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' });
    expect(created).toMatchObject({ ok: true, value: { kind: 'collection', name: 'Orders' } });
    const tree = (await h.call('collections.tree', { workspaceId: h.workspaceId })) as unknown as {
      nodes: { name: string }[];
    };
    expect(tree.nodes.map((node) => node.name)).toEqual(['Orders']);
    h.db.dispose();
  });

  it('Given a collection, when every change is applied, then each one works and answers with the id it concerns', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'C' }));
    const folder = idOf(await h.call('collections.change', { action: 'addFolder', parentId: collection, name: 'F' }));
    const request = idOf(
      await h.call('collections.change', { action: 'addRequest', parentId: folder, name: 'R', method: 'POST' }),
    );
    const plain = idOf(await h.call('collections.change', { action: 'addRequest', parentId: folder, name: 'S' }));
    expect(await h.call('collections.change', { action: 'rename', id: request, name: 'R2' })).toMatchObject({
      ok: true,
      value: { id: request },
    });
    await h.call('collections.change', { action: 'description', id: collection, description: 'About' });
    await h.call('collections.change', { action: 'move', id: plain, parentId: collection, index: 0 });
    await h.call('collections.change', { action: 'move', id: plain, index: 0 });
    await h.call('collections.change', { action: 'sort', workspaceId: h.workspaceId, parentId: folder, by: 'name' });
    await h.call('collections.change', { action: 'sort', workspaceId: h.workspaceId, by: 'method' });
    const copy = idOf(await h.call('collections.change', { action: 'duplicate', id: collection }));
    expect(copy).not.toBe(collection);
    expect(await h.call('collections.change', { action: 'delete', id: copy })).toMatchObject({
      ok: true,
      value: { id: copy },
    });
    const overview = await h.call('collections.overview', { id: collection });
    expect(overview).toMatchObject({
      ok: true,
      value: { requestCount: 2, folderCount: 1, node: { description: 'About' } },
    });
    h.db.dispose();
  });

  it('Given refused operations, when they are asked, then the answer carries the code instead of failing', async () => {
    const h = await harness();
    expect(await h.call('collections.create', { workspaceId: h.workspaceId, name: ' ' })).toMatchObject({
      ok: false,
      code: 'NAME_REQUIRED',
    });
    expect(await h.call('collections.overview', { id: 'missing' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(await h.call('collections.change', { action: 'delete', id: 'missing' })).toMatchObject({
      ok: false,
      code: 'NOT_FOUND',
    });
    h.db.dispose();
  });
});
