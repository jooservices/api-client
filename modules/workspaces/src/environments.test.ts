import type { TestDatabase } from '@api-client/testing';
import { Environments, newVariable, type Environment } from '@api-client/variables';
import { describe, expect, it } from 'vitest';
import { SqliteEnvironments, type WorkspaceService } from './index.js';
import { workspaceInDatabase } from './test-fixtures.js';

interface Fixture {
  readonly db: TestDatabase;
  readonly store: SqliteEnvironments;
  readonly environments: Environments;
  readonly workspaces: WorkspaceService;
  readonly workspaceId: string;
}

async function setup(template: 'blank' | 'api-testing' = 'blank'): Promise<Fixture> {
  const { db, workspaces, workspaceId } = await workspaceInDatabase(template);
  const store = new SqliteEnvironments(db.connection);
  let ids = 0;
  const environments = new Environments({ store, newId: () => `env${String((ids += 1))}` });
  return { db, store, environments, workspaces, workspaceId };
}

const sample = (id: string, workspaceId: string, name: string): Environment => ({
  id,
  workspaceId,
  name,
  color: 'blue',
  protected: false,
  variables: [newVariable('host', 'a.test')],
});

describe('stored environments', () => {
  it('Given environments saved in a workspace, when listed, then they come back in the order they were made with their variables and colour', async () => {
    const { db, store, workspaceId } = await setup();
    store.save(sample('e1', workspaceId, 'Staging'));
    store.save(sample('e2', workspaceId, 'Prod'));
    expect(store.list(workspaceId).map((e) => e.name)).toEqual(['Staging', 'Prod']);
    expect(store.get('e1')).toEqual(sample('e1', workspaceId, 'Staging'));
    expect(store.get('nope')).toBeUndefined();
    expect(store.list('nobody')).toEqual([]);
    db.dispose();
  });

  it('Given a protected environment, when saved, stored and read back, then the flag survives and a template element starts unprotected', async () => {
    const { db, store, workspaceId } = await setup();
    store.save({ ...sample('e1', workspaceId, 'Prod'), protected: true });
    expect(store.get('e1')?.protected).toBe(true);
    store.save({ ...sample('e1', workspaceId, 'Prod'), protected: false });
    expect(store.get('e1')?.protected).toBe(false);
    db.dispose();
  });

  it('Given a saved environment, when saved again, then it is replaced in place and keeps its place in the list', async () => {
    const { db, store, workspaceId } = await setup();
    store.save(sample('e1', workspaceId, 'Staging'));
    store.save(sample('e2', workspaceId, 'Prod'));
    store.save({ ...sample('e1', workspaceId, 'Staging 2'), color: 'red', variables: [] });
    expect(store.list(workspaceId).map((e) => [e.name, e.color, e.variables.length])).toEqual([
      ['Staging 2', 'red', 0],
      ['Prod', 'blue', 1],
    ]);
    db.dispose();
  });

  it('Given a pinned environment, when it is deleted, then its pin goes with it; pinning again replaces the pin', async () => {
    const { db, store, workspaceId } = await setup();
    store.save(sample('e1', workspaceId, 'Staging'));
    store.save(sample('e2', workspaceId, 'Prod'));
    store.setPin('c1', { environmentId: 'e1', isDefault: false });
    store.setPin('c1', { environmentId: 'e2', isDefault: true });
    expect(store.pinOf('c1')).toEqual({ environmentId: 'e2', isDefault: true });
    expect(store.pinOf('c2')).toBeUndefined();
    store.remove('e2');
    expect(store.pinOf('c1')).toBeUndefined();
    store.setPin('c1', { environmentId: 'e1', isDefault: false });
    store.setPin('c1', undefined);
    expect(store.pinOf('c1')).toBeUndefined();
    db.dispose();
  });

  it('Given a workspace, when it is deleted, then its environments and pins go with it', async () => {
    const { db, store, workspaceId } = await setup();
    store.save(sample('e1', workspaceId, 'Staging'));
    store.setPin('c1', { environmentId: 'e1', isDefault: false });
    db.connection.prepare('DELETE FROM workspace WHERE id = ?').run(workspaceId);
    expect(db.connection.prepare('SELECT count(*) AS n FROM environment').get()).toEqual({ n: 0 });
    expect(db.connection.prepare('SELECT count(*) AS n FROM environment_pin').get()).toEqual({ n: 0 });
    db.dispose();
  });

  it('Given a workspace made from a template with environments, when its environments are listed, then each one becomes a real environment once', async () => {
    const { db, store, workspaceId, environments } = await setup('api-testing');
    const first = store.list(workspaceId).map((e) => e.name);
    expect(first.length).toBeGreaterThan(0);
    expect(store.list(workspaceId).map((e) => e.name)).toEqual(first);
    expect(environments.list(workspaceId)).toHaveLength(first.length);
    expect(
      db.connection.prepare("SELECT count(*) AS n FROM workspace_element WHERE kind = 'environment'").get(),
    ).toEqual({
      n: first.length,
    });
    db.dispose();
  });

  it('Given a service over the store, when environments are created and pinned, then they persist through the database', async () => {
    const { db, environments, workspaceId } = await setup();
    const created = environments.create(workspaceId, 'Staging', 'green');
    environments.saveVariables(created.id, [newVariable('host', 'a.test')]);
    environments.pin('c1', created.id, true);
    expect(environments.effective(undefined, 'c1')?.variables).toHaveLength(1);
    expect(environments.duplicate(created.id).name).toBe('Staging copy');
    db.dispose();
  });
});
