import { Router } from '@api-client/ipc';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import {
  HomeService,
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteNodeRepository,
  SqliteRecentElements,
  SqliteWorkspaceRepository,
  WorkspaceService,
  workspaceMigrations,
} from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { registerHomeChannels } from './home-ipc.js';

describe('home channel', () => {
  it('Given a profile with a request, when Home is asked, then the answer lists it, the workspace and no runs or attention items', async () => {
    const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
      )
      .run();
    let n = 0;
    const workspaces = new WorkspaceService({
      workspaces: new SqliteWorkspaceRepository(db.connection),
      documents: new SqliteDocumentRepository(db.connection),
      elements: new SqliteElementRepository(db.connection),
      activity: new SqliteActivityLog(db.connection),
      clock: { now: () => new Date('2026-11-28T10:00:00Z') },
      ids: { next: () => `id${String((n += 1))}` },
    });
    const workspace = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' });
    new SqliteNodeRepository(db.connection).insert({
      id: 'r1',
      workspaceId: workspace.id,
      parentId: undefined,
      kind: 'request',
      name: 'Get orders',
      position: 0,
      description: '',
      tags: [],
      status: 'draft',
      method: 'GET',
      protocol: 'http',
      createdAt: '2026-11-28T10:00:00.000Z',
      modifiedAt: '2026-11-28T10:00:00.000Z',
    });
    const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
    const home = new HomeService({ elements: new SqliteRecentElements(db.connection), workspaces, providers: [] });
    registerHomeChannels(router, home, () => 'p1');
    const reply = (await router.handle('home.get', 'app://bundle/', {})) as {
      ok: true;
      value: {
        elements: { id: string; name: string }[];
        workspaces: { name: string }[];
        runs: unknown[];
        attention: unknown[];
      };
    };
    expect(reply.value.elements.map((e) => e.name)).toEqual(['Get orders']);
    expect(reply.value.workspaces.map((w) => w.name)).toEqual(['Alpha']);
    expect(reply.value.runs).toEqual([]);
    expect(reply.value.attention).toEqual([]);
    db.dispose();
  });
});
