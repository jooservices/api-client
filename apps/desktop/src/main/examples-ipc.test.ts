import { Router } from '@api-client/ipc';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import {
  CollectionService,
  ExampleService,
  SqliteActivityLog,
  SqliteExampleRepository,
  SqliteNodeRepository,
  SqliteRequestContentRepository,
  SqliteWorkspaceRepository,
  workspaceMigrations,
} from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { registerExampleChannels } from './examples-ipc.js';

const response = {
  status: 200,
  statusText: 'OK',
  headers: [{ key: 'X-A', value: '1' }],
  body: '{"ok":true}',
  format: 'json' as const,
};
const draft = { name: 'First', description: 'd', request: '{"method":"GET"}', response };

async function harness(): Promise<{
  call(channel: string, request: unknown): Promise<unknown>;
  requestId: string;
  dispose(): void;
}> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  const ids = { next: () => `id${String((n += 1))}` };
  const clock = { now: () => new Date('2026-11-29T09:00:00Z') };
  const activity = new SqliteActivityLog(db.connection);
  const nodes = new SqliteNodeRepository(db.connection);
  const workspaces = new SqliteWorkspaceRepository(db.connection);
  workspaces.insert({
    id: 'w1',
    profileId: 'p1',
    name: 'W',
    description: '',
    template: 'blank',
    favourite: false,
    tags: [],
    defaultEnvironment: undefined,
    themeColor: undefined,
    createdAt: '2026-11-29T09:00:00.000Z',
    lastOpenedAt: '2026-11-29T09:00:00.000Z',
  });
  const collections = new CollectionService({ nodes, activity, clock, ids });
  const collection = collections.createCollection('w1', 'C');
  const request = collections.addRequest(collection.id, 'R');
  const service = new ExampleService({
    nodes,
    contents: new SqliteRequestContentRepository(db.connection),
    examples: new SqliteExampleRepository(db.connection),
    activity,
    clock,
    ids,
  });
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerExampleChannels(router, service);
  return {
    // The router wraps the answer of a channel in its own reply; the tests read the answer itself.
    call: async (channel, input) => {
      const reply = await router.handle(channel, 'app://bundle/', input);
      return reply.ok ? reply.value : reply;
    },
    requestId: request.id,
    dispose: () => {
      db.dispose();
    },
  };
}

describe('example channels', () => {
  it('Given a request, when an example is created, listed, edited and tried, then each channel answers with it', async () => {
    const h = await harness();
    const created = (await h.call('examples.create', { requestId: h.requestId, draft })) as {
      value: { id: string };
    };
    expect(created).toMatchObject({ ok: true, value: { name: 'First', requestId: h.requestId } });
    const id = created.value.id;
    expect(await h.call('examples.list', { requestId: h.requestId })).toMatchObject({
      ok: true,
      value: { examples: [{ id, name: 'First' }] },
    });
    expect(await h.call('examples.update', { id, draft: { ...draft, description: 'changed' } })).toMatchObject({
      ok: true,
      value: { description: 'changed' },
    });
    expect(await h.call('examples.try', { id })).toEqual({
      ok: true,
      value: { title: 'First', request: '{"method":"GET"}' },
    });
    h.dispose();
  });

  it('Given a request, when Add example starts and a response is saved as an example, then the draft and the example are answered', async () => {
    const h = await harness();
    expect(await h.call('examples.blank', { requestId: h.requestId })).toMatchObject({
      ok: true,
      value: { name: 'Example', response: { status: 200 } },
    });
    expect(
      await h.call('examples.fromResponse', {
        requestId: h.requestId,
        request: '{"sent":1}',
        response: { ...response, status: 404 },
      }),
    ).toMatchObject({ ok: true, value: { name: 'Example 404', request: '{"sent":1}' } });
    h.dispose();
  });

  it('Given an example, when it is renamed, duplicated and removed, then each change answers the id', async () => {
    const h = await harness();
    const created = (await h.call('examples.create', { requestId: h.requestId, draft })) as {
      value: { id: string };
    };
    const id = created.value.id;
    expect(await h.call('examples.change', { action: 'rename', id, name: 'Renamed' })).toEqual({
      ok: true,
      value: { id },
    });
    const duplicate = (await h.call('examples.change', { action: 'duplicate', id })) as { value: { id: string } };
    expect(duplicate.value.id).not.toBe(id);
    expect(await h.call('examples.change', { action: 'remove', id })).toEqual({ ok: true, value: { id } });
    h.dispose();
  });

  it('Given a refused operation, when it is called, then the answer carries the code and the message instead of failing', async () => {
    const h = await harness();
    expect(await h.call('examples.list', { requestId: 'missing' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(
      await h.call('examples.create', {
        requestId: h.requestId,
        draft: { ...draft, response: { ...response, status: 1 } },
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_EXAMPLE' });
    h.dispose();
  });
});
