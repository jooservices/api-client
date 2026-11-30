import { Router } from '@api-client/ipc';
import { SearchService } from '@api-client/search';
import type { FindReplaceService } from '@api-client/workspaces';
import { describe, expect, it, vi } from 'vitest';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { registerSavedRequestChannels } from './saved-requests-ipc.js';
import { registerSearchChannels } from './search-ipc.js';

async function harness(): Promise<CollectionHarness> {
  const h = await collectionHarness();
  registerCollectionChannels(h.router, h.services, () => 'Ann');
  registerSavedRequestChannels(h.router, h.services, () => 'Ann');
  registerSearchChannels(h.router, h.services, () => 'Ann');
  return h;
}

const idOf = (answer: { value?: unknown }): string => (answer.value as { id: string }).id;

const request = (url: string): string =>
  JSON.stringify({
    version: 1,
    request: {
      protocol: 'http',
      name: 'x',
      method: 'GET',
      url,
      params: [],
      headers: [],
      body: { schemaVersion: 1, mode: 'none' },
    },
  });

const SPEC = {
  find: 'staging',
  replace: 'production',
  regex: false,
  caseSensitive: false,
  wholeWord: false,
  fields: [],
  kinds: [],
};

async function seeded(): Promise<{ h: CollectionHarness; collection: string; saved: string }> {
  const h = await harness();
  const collection = idOf(await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Orders' }));
  const saved = idOf(
    await h.call('requests.save', {
      parentId: collection,
      name: 'List orders',
      description: '',
      method: 'GET',
      content: request('https://staging.example.test/orders'),
    }),
  );
  return { h, collection, saved };
}

describe('search channels', () => {
  it('Given saved requests, when the search box is used, then results come grouped with their path and a snippet', async () => {
    const { h, saved } = await seeded();
    const answer = (await h.call('search.query', {
      workspaceId: h.workspaceId,
      text: 'orders',
      bodies: false,
      headers: false,
      scripts: false,
    })) as unknown as {
      mode: string;
      groups: { kind: string; hits: { id: string; path: string[]; field: string }[] }[];
    };
    expect(answer.mode).toBe('search');
    expect(answer.groups.map((group) => group.kind)).toEqual(['collection', 'request']);
    expect(answer.groups[1]?.hits[0]).toMatchObject({ id: saved, path: ['Orders'], field: 'name' });
  });

  it('Given a text that starts with a greater-than sign, when searched, then the answer is a command', async () => {
    const { h } = await seeded();
    expect(
      await h.call('search.query', {
        workspaceId: h.workspaceId,
        text: '> save',
        bodies: false,
        headers: false,
        scripts: false,
      }),
    ).toEqual({ mode: 'command', text: 'save' });
  });

  it('Given a find, when previewed, replaced and undone, then the matches, the change and its undo are answered', async () => {
    const { h, saved } = await seeded();
    const preview = await h.call('find.preview', { workspaceId: h.workspaceId, spec: SPEC, unsaved: [] });
    expect(preview).toMatchObject({ ok: true, value: { total: 1, elements: 1 } });
    const skipped = await h.call('find.preview', { workspaceId: h.workspaceId, spec: SPEC, unsaved: [saved] });
    expect(skipped).toMatchObject({ ok: true, value: { total: 0, skipped: [{ id: saved }] } });
    const replaced = await h.call('find.replace', { workspaceId: h.workspaceId, spec: SPEC, unsaved: [] });
    expect(replaced).toMatchObject({ ok: true, value: { replaced: 1, elements: 1 } });
    const entryIds = (replaced.value as { entryIds: string[] }).entryIds;
    expect(await h.call('requests.read', { id: saved })).toMatchObject({
      value: { content: expect.stringContaining('production.example.test') as string },
    });
    expect(await h.call('find.undo', { entryIds })).toMatchObject({ ok: true });
    expect(await h.call('requests.read', { id: saved })).toMatchObject({
      value: { content: expect.stringContaining('staging.example.test') as string },
    });
  });

  it('Given a selection, when replaced, then only the selected field changes', async () => {
    const { h, saved } = await seeded();
    const selection = [{ elementId: saved, field: 'name' }];
    const reply = await h.call('find.replace', {
      workspaceId: h.workspaceId,
      spec: { ...SPEC, find: 'orders', replace: 'invoices', fields: ['name', 'url'] },
      unsaved: [],
      selection,
    });
    expect(reply).toMatchObject({ ok: true, value: { replaced: 1 } });
  });

  it('Given empty text or a pattern that is not valid, when previewed, then the answer says why instead of failing', async () => {
    const { h } = await seeded();
    expect(
      await h.call('find.preview', { workspaceId: h.workspaceId, spec: { ...SPEC, find: '' }, unsaved: [] }),
    ).toMatchObject({
      ok: false,
      code: 'EMPTY',
    });
    expect(
      await h.call('find.replace', {
        workspaceId: h.workspaceId,
        spec: { ...SPEC, find: '(', regex: true },
        unsaved: [],
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_PATTERN' });
  });

  it('Given an undo of an unknown change, when asked, then the refusal is answered', async () => {
    const { h } = await seeded();
    expect(await h.call('find.undo', { entryIds: ['nothing'] })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });

  it('Given a service that fails in an unexpected way, when asked, then it is a real failure and not an answer', async () => {
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    const broken = {
      preview: () => {
        throw new Error('disk');
      },
    } as unknown as FindReplaceService;
    registerSearchChannels(
      router,
      { search: new SearchService({ search: () => [] }), findReplace: broken },
      () => 'Ann',
    );
    expect(await router.handle('find.preview', 'app://bundle/', { workspaceId: 'w', spec: SPEC, unsaved: [] })).toEqual(
      {
        ok: false,
        code: 'HANDLER_FAILED',
      },
    );
  });
});
