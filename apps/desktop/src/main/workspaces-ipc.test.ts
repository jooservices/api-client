import { Router } from '@api-client/ipc';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import {
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteWorkspaceRepository,
  WorkspaceService,
  workspaceMigrations,
} from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { registerWorkspaceChannels } from './workspaces-ipc.js';

interface Harness {
  readonly db: TestDatabase;
  call(channel: string, request: unknown): Promise<unknown>;
}

async function harness(serviceOverride?: Partial<WorkspaceService>): Promise<Harness> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  const real = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(db.connection),
    documents: new SqliteDocumentRepository(db.connection),
    elements: new SqliteElementRepository(db.connection),
    activity: new SqliteActivityLog(db.connection),
    clock: { now: () => new Date('2026-11-28T10:00:00Z') },
    ids: { next: () => `id${String((n += 1))}` },
  });
  const service = Object.assign(Object.create(real) as WorkspaceService, serviceOverride);
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerWorkspaceChannels(router, service, () => 'p1');
  return { db, call: (channel, request) => router.handle(channel, 'app://bundle/', request) };
}

interface Reply {
  ok: boolean;
  value?: Record<string, unknown> & { id?: string };
  code?: string;
}

async function value(h: Harness, channel: string, request: unknown): Promise<Record<string, unknown> & { id: string }> {
  const reply = (await h.call(channel, request)) as { ok: true; value: Reply };
  const inner = reply.value as unknown as { ok: boolean; value: Record<string, unknown> & { id: string } };
  expect(inner.ok).toBe(true);
  return inner.value;
}

const create = (h: Harness, name: string, template = 'blank'): Promise<Record<string, unknown> & { id: string }> =>
  value(h, 'workspaces.create', { name, description: '', template });

describe('workspace channels', () => {
  it('Given a profile, when the list is asked, then the default workspace exists and the filter narrows the lists', async () => {
    const h = await harness();
    const reply = (await h.call('workspaces.list', { filter: '' })) as {
      ok: boolean;
      value: { all: { name: string }[] };
    };
    expect(reply.value.all.map((w) => w.name)).toEqual(['My Workspace']);
    const none = (await h.call('workspaces.list', { filter: 'zzz' })) as { value: { all: unknown[] } };
    expect(none.value.all).toEqual([]);
    h.db.dispose();
  });

  it('Given create, change, duplicate and delete calls, when made, then each reaches the service and answers with the outcome', async () => {
    const h = await harness();
    const alpha = await create(h, 'Alpha', 'api-testing');
    for (const change of [
      { kind: 'rename', name: 'Renamed' },
      { kind: 'description', description: 'About' },
      { kind: 'favourite', favourite: true },
      { kind: 'tags', tags: ['a'] },
      { kind: 'settings', defaultEnvironment: 'Local', themeColor: '#336699' },
      { kind: 'open' },
    ]) {
      expect((await value(h, 'workspaces.change', { id: alpha.id, change })).id).toBe(alpha.id);
    }
    const copy = await value(h, 'workspaces.duplicate', { id: alpha.id });
    expect(copy['name']).toBe('Renamed copy');
    await value(h, 'workspaces.delete', { id: copy.id, confirmation: 'Renamed copy' });
    h.db.dispose();
  });

  it('Given a refused operation, when called, then the answer carries the code and message instead of failing', async () => {
    const h = await harness();
    await create(h, 'Alpha');
    const reply = (await h.call('workspaces.create', { name: 'alpha', description: '', template: 'blank' })) as {
      value: { ok: boolean; code: string; message: string };
    };
    expect(reply.value).toMatchObject({ ok: false, code: 'NAME_TAKEN' });
    expect(reply.value.message).toContain('already');
    h.db.dispose();
  });

  it('Given an error that is not a refusal, when raised by the service, then the call fails as a handler failure', async () => {
    const h = await harness({
      duplicate: () => {
        throw new Error('disk full');
      },
    });
    expect(await h.call('workspaces.duplicate', { id: 'x' })).toEqual({ ok: false, code: 'HANDLER_FAILED' });
    h.db.dispose();
  });

  it('Given documents, when created, updated and pinned, then the overview shows the pinned one and the element counts', async () => {
    const h = await harness();
    const workspace = await create(h, 'Alpha', 'api-design');
    const doc = await value(h, 'workspaces.document', {
      action: 'create',
      workspaceId: workspace.id,
      title: 'Notes',
      body: 'b',
    });
    await value(h, 'workspaces.document', { action: 'update', id: doc.id, title: 'Notes 2', body: 'c' });
    await value(h, 'workspaces.document', { action: 'pin', id: doc.id });
    const overview = await value(h, 'workspaces.overview', { id: workspace.id });
    expect((overview['readme'] as { id: string }).id).toBe(doc.id);
    expect(overview['counts']).toEqual({ collection: 1 });
    h.db.dispose();
  });

  it('Given elements, when moved and copied between workspaces, then the count of affected elements is returned', async () => {
    const h = await harness();
    const from = await create(h, 'From', 'api-testing');
    const to = await create(h, 'To');
    const overview = await value(h, 'workspaces.overview', { id: from.id });
    const ids = (overview['elements'] as { id: string }[]).map((e) => e.id);
    expect(await value(h, 'workspaces.elements', { action: 'copy', ids, toWorkspaceId: to.id })).toEqual({
      count: 2,
    } as never);
    expect(
      await value(h, 'workspaces.elements', { action: 'move', ids: ids.slice(0, 1), toWorkspaceId: to.id }),
    ).toEqual({ count: 1 } as never);
    h.db.dispose();
  });
});
