import { describe, expect, it } from 'vitest';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerChangelogChannels } from './changelog-ipc.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { registerSavedRequestChannels } from './saved-requests-ipc.js';

async function harness(): Promise<CollectionHarness> {
  const h = await collectionHarness();
  registerCollectionChannels(h.router, h.services, () => 'Ann');
  registerSavedRequestChannels(h.router, h.services, () => 'Ann');
  registerChangelogChannels(h.router, h.services, () => 'Ann');
  return h;
}

const idOf = (answer: { value?: unknown }): string => (answer.value as { id: string }).id;

interface EntryView {
  id: string;
  summary: string;
  profileName: string;
  changes: { kind: string; name: string; fields: { path: string }[] }[];
}

async function entries(h: CollectionHarness, collectionId: string): Promise<EntryView[]> {
  const reply = await h.call('changelog.list', { collectionId });
  return (reply.value as { entries: EntryView[] }).entries;
}

const SAVE = { description: '', method: 'GET', content: '{"v":1}' };

describe('changelog channels', () => {
  it('Given changes through the collection and request channels, when the changelog is listed, then each save is an entry with who, what and the diff', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' }));
    const request = idOf(await h.call('requests.save', { parentId: collection, name: 'List', ...SAVE }));
    await h.call('requests.update', { id: request, name: 'List', method: 'GET', content: '{"v":2}' });
    await h.call('collections.change', { action: 'rename', id: request, name: 'List all' });
    const list = await entries(h, collection);
    expect(list.map((e) => e.summary)).toEqual([
      'Changed request "List all"',
      'Changed request "List"',
      'Created request "List"',
      'Created collection "Orders"',
    ]);
    expect(list[0]).toMatchObject({ profileName: 'Ann' });
    expect(list[0]?.changes[0]?.fields.map((f) => f.path)).toEqual(['node.name']);
    expect(list[1]?.changes[0]?.fields.map((f) => f.path)).toEqual(['stored.content']);
  });

  it('Given an entry, when the collection is reverted to it, then the earlier state returns as a new entry', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' }));
    const request = idOf(await h.call('requests.save', { parentId: collection, name: 'List', ...SAVE }));
    await h.call('requests.update', { id: request, name: 'List', method: 'GET', content: '{"v":2}' });
    const created = (await entries(h, collection)).find((e) => e.summary.startsWith('Created request'));
    expect(await h.call('changelog.revert', { entryId: created?.id })).toMatchObject({ ok: true });
    expect(await h.call('requests.read', { id: request })).toMatchObject({ value: { content: '{"v":1}' } });
    expect((await entries(h, collection))[0]?.summary).toContain('Reverted to');
    expect(await h.call('changelog.revert', { entryId: 'nope' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });
});

describe('trash channels', () => {
  it('Given a deleted collection, when the trash is listed, then it is there and recovering brings it back with its requests', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' }));
    const request = idOf(await h.call('requests.save', { parentId: collection, name: 'List', ...SAVE }));
    expect(await h.call('collections.change', { action: 'delete', id: collection })).toMatchObject({ ok: true });
    const listed = await h.call('trash.list', { workspaceId: h.workspaceId });
    const items = (listed.value as { items: { id: string; name: string }[]; retentionDays: number }).items;
    expect(items.map((i) => i.name)).toEqual(['Orders']);
    expect((listed.value as { retentionDays: number }).retentionDays).toBe(30);
    expect(await h.call('requests.read', { id: request })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(await h.call('trash.recover', { id: items[0]?.id })).toMatchObject({ ok: true, value: { id: collection } });
    expect(await h.call('requests.read', { id: request })).toMatchObject({ ok: true, value: { content: '{"v":1}' } });
    expect((await h.call('trash.list', { workspaceId: h.workspaceId })).value).toMatchObject({ items: [] });
  });

  it('Given a collection deleted through the sidebar delete, when it is undone, then it is recovered from the trash', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' }));
    const removed = await h.call('requests.remove', { id: collection });
    const token = (removed.value as { token: string }).token;
    expect(token.startsWith('trash:')).toBe(true);
    expect(await h.call('requests.undo', { token })).toMatchObject({ ok: true, value: { id: collection } });
    const plain = idOf(await h.call('collections.change', { action: 'addFolder', parentId: collection, name: 'F' }));
    const folder = await h.call('requests.remove', { id: plain });
    const undone = await h.call('requests.undo', { token: (folder.value as { token: string }).token });
    expect(undone).toMatchObject({ ok: true, value: { id: plain } });
  });

  it('Given an item in the trash, when it is deleted for good, then it is gone and a second delete is refused', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' }));
    await h.call('collections.change', { action: 'delete', id: collection });
    const listed = await h.call('trash.list', { workspaceId: h.workspaceId });
    const id = (listed.value as { items: { id: string }[] }).items[0]?.id;
    expect(await h.call('trash.delete', { id })).toMatchObject({ ok: true });
    expect(await h.call('trash.delete', { id })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });
});

describe('tracked request channels', () => {
  it('Given copy and sort changes, when they run, then they work and are recorded for the collection', async () => {
    const h = await harness();
    const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' }));
    const request = idOf(await h.call('requests.save', { parentId: collection, name: 'List', ...SAVE }));
    expect(await h.call('requests.copy', { ids: [request], targetParentId: collection, asCopy: true })).toMatchObject({
      ok: true,
    });
    await h.call('collections.change', {
      action: 'sort',
      workspaceId: h.workspaceId,
      parentId: collection,
      by: 'name',
    });
    await h.call('collections.change', { action: 'sort', workspaceId: h.workspaceId, by: 'name' });
    expect((await entries(h, collection)).map((e) => e.summary)[0]).toContain('request');
  });
});
