import { COLLECTION_STATUSES } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { COLLECTION_STATUS_OPTIONS, statusLabel } from '../shared/collection-channels.js';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerCollectionChannels } from './collections-ipc.js';

async function harness(): Promise<CollectionHarness> {
  const h = await collectionHarness();
  registerCollectionChannels(h.router, h.services, () => 'Ann');
  return h;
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
  });

  it('Given a collection, when its tags and status are changed, then the overview shows them and the changelog records both', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'C' }));
    await h.call('collections.change', { action: 'tags', id: collection, tags: [' Payments ', 'ops', 'payments'] });
    expect(await h.call('collections.change', { action: 'status', id: collection, status: 'stable' })).toMatchObject({
      ok: true,
      value: { id: collection },
    });
    expect(await h.call('collections.overview', { id: collection })).toMatchObject({
      ok: true,
      value: { node: { tags: ['Payments', 'ops'], status: 'stable' } },
    });
    const fields = h.services.changelog.history(collection).flatMap((entry) => entry.changes);
    expect(JSON.stringify(fields)).toContain('stable');
    expect(JSON.stringify(fields)).toContain('Payments');
  });

  it('Given the statuses of the interface, when compared with the module, then the same values and labels exist', () => {
    expect(COLLECTION_STATUS_OPTIONS.map((option) => option.value)).toEqual([...COLLECTION_STATUSES]);
    expect(statusLabel('in-review')).toBe('In review');
    expect(statusLabel('unknown')).toBe('unknown');
  });

  it('Given tags or a status that are not valid, when they are changed, then the answer carries the code', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'C' }));
    const folder = idOf(await h.call('collections.change', { action: 'addFolder', parentId: collection, name: 'F' }));
    expect(await h.call('collections.change', { action: 'status', id: collection, status: 'done' })).toMatchObject({
      ok: false,
      code: 'INVALID_STATUS',
    });
    expect(await h.call('collections.change', { action: 'tags', id: folder, tags: ['a'] })).toMatchObject({
      ok: false,
      code: 'INVALID_KIND',
    });
    expect(
      await h.call('collections.change', { action: 'tags', id: collection, tags: ['x'.repeat(31)] }),
    ).toMatchObject({ ok: false, code: 'INVALID_TAG' });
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
  });
});
