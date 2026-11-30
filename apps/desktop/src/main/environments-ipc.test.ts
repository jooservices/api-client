import { describe, expect, it } from 'vitest';
import type { SendInputMessage } from '../shared/execution-channels.js';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { registerEnvironmentChannels } from './environments-ipc.js';
import { createMessageResolver } from './variables-ipc.js';

interface Setup {
  readonly h: CollectionHarness;
  readonly collectionId: string;
  readonly requestId: string;
}

async function setup(): Promise<Setup> {
  const h = await collectionHarness();
  registerCollectionChannels(h.router, h.services, () => 'Ann');
  registerEnvironmentChannels(h.router, h.services.variableServices);
  const created = (await h.call('collections.create', { workspaceId: h.workspaceId, name: 'C' })) as unknown as {
    value: { id: string };
  };
  const added = (await h.call('collections.change', {
    action: 'addRequest',
    parentId: created.value.id,
    name: 'R',
  })) as unknown as { value: { id: string } };
  return { h, collectionId: created.value.id, requestId: added.value.id };
}

const variable = (name: string, initialValue: string, currentValue = initialValue): object => ({
  name,
  initialValue,
  currentValue,
  enabled: true,
  description: '',
  type: 'default',
});

interface Listed {
  readonly environments: { id: string; name: string; color: string; variables: { name: string }[] }[];
}

describe('environment channels', () => {
  it('Given a workspace, when environments are created, renamed, coloured, duplicated and deleted, then each answer carries the list as it is', async () => {
    const { h } = await setup();
    const workspaceId = h.workspaceId;
    const created = (await h.call('environments.change', {
      action: 'create',
      workspaceId,
      name: 'Staging',
      color: 'green',
    })) as unknown as {
      ok: true;
      environments: Listed['environments'];
      changedId: string;
    };
    expect(created.environments.map((e) => [e.name, e.color])).toEqual([['Staging', 'green']]);
    const id = created.changedId;
    expect(await h.call('environments.change', { action: 'rename', id, name: 'Stage' })).toMatchObject({ ok: true });
    expect(await h.call('environments.change', { action: 'color', id, color: 'red' })).toMatchObject({ ok: true });
    const duplicated = (await h.call('environments.change', { action: 'duplicate', id })) as unknown as {
      environments: Listed['environments'];
    };
    expect(duplicated.environments.map((e) => [e.name, e.color])).toEqual([
      ['Stage', 'red'],
      ['Stage copy', 'red'],
    ]);
    const removed = (await h.call('environments.change', { action: 'remove', id })) as unknown as {
      environments: Listed['environments'];
      changedId?: string;
    };
    expect(removed.environments.map((e) => e.name)).toEqual(['Stage copy']);
    expect(removed.changedId).toBeUndefined();
    expect(((await h.call('environments.list', { workspaceId })) as unknown as Listed).environments).toHaveLength(1);
  });

  it('Given bad requests, when a change is made, then the refusal names the problem', async () => {
    const { h } = await setup();
    const workspaceId = h.workspaceId;
    await h.call('environments.change', { action: 'create', workspaceId, name: 'A' });
    expect(await h.call('environments.change', { action: 'create', workspaceId, name: 'a' })).toEqual({
      ok: false,
      problem: 'NAME_TAKEN',
    });
    expect(await h.call('environments.change', { action: 'create', workspaceId, name: ' ' })).toEqual({
      ok: false,
      problem: 'NAME_INVALID',
    });
    expect(await h.call('environments.change', { action: 'rename', id: 'nope', name: 'X' })).toEqual({
      ok: false,
      problem: 'NOT_FOUND',
    });
    expect(await h.call('environments.change', { action: 'remove', id: 'nope' })).toEqual({
      ok: false,
      problem: 'NOT_FOUND',
    });
    const [first] = ((await h.call('environments.list', { workspaceId })) as unknown as Listed).environments;
    const id = String(first?.id);
    expect(await h.call('environments.change', { action: 'color', id, color: 'teal' })).toEqual({
      ok: false,
      problem: 'COLOR_INVALID',
    });
    expect(
      await h.call('environments.change', { action: 'saveVariables', id, variables: [variable('a b', '1')] }),
    ).toEqual({
      ok: false,
      problem: 'NAME_INVALID',
    });
  });

  it('Given variables saved in an environment, when persisting and resetting all, then the current and the initial values follow', async () => {
    const { h } = await setup();
    const workspaceId = h.workspaceId;
    const created = (await h.call('environments.change', { action: 'create', workspaceId, name: 'A' })) as unknown as {
      changedId: string;
    };
    const id = created.changedId;
    await h.call('environments.change', {
      action: 'saveVariables',
      id,
      variables: [variable('host', 'a.test', 'b.test')],
    });
    const persisted = (await h.call('environments.change', { action: 'persistAll', id })) as unknown as {
      environments: { variables: { initialValue: string; currentValue: string }[] }[];
    };
    expect(persisted.environments[0]?.variables[0]).toMatchObject({ initialValue: 'b.test', currentValue: 'b.test' });
    await h.call('environments.change', {
      action: 'saveVariables',
      id,
      variables: [variable('host', 'a.test', 'b.test')],
    });
    const reset = (await h.call('environments.change', { action: 'resetAll', id })) as unknown as {
      environments: { variables: { initialValue: string; currentValue: string }[] }[];
    };
    expect(reset.environments[0]?.variables[0]).toMatchObject({ initialValue: 'a.test', currentValue: 'a.test' });
  });

  it('Given a collection, when an environment is pinned, read back and unpinned, then the pin follows; an unknown environment is refused', async () => {
    const { h, collectionId, requestId } = await setup();
    const created = (await h.call('environments.change', {
      action: 'create',
      workspaceId: h.workspaceId,
      name: 'A',
    })) as unknown as { changedId: string };
    expect(
      await h.call('environments.pin', { collectionId, environmentId: created.changedId, isDefault: true }),
    ).toEqual({
      ok: true,
      pin: { environmentId: created.changedId, isDefault: true },
    });
    for (const elementId of [requestId, collectionId]) {
      expect(await h.call('environments.pinOf', { elementId })).toEqual({
        pin: { environmentId: created.changedId, isDefault: true },
      });
    }
    expect(await h.call('environments.pin', { collectionId })).toEqual({ ok: true });
    expect(await h.call('environments.pinOf', { elementId: requestId })).toEqual({});
    expect(await h.call('environments.pinOf', { elementId: 'nope' })).toEqual({});
    expect(await h.call('environments.pin', { collectionId, environmentId: 'nope' })).toEqual({
      ok: false,
      problem: 'NOT_FOUND',
    });
    expect(await h.call('environments.pin', { collectionId, environmentId: created.changedId })).toEqual({
      ok: true,
      pin: { environmentId: created.changedId, isDefault: false },
    });
  });
});

describe('scope variable channels', () => {
  it('Given the globals and a collection, when their tables are saved, read, persisted and reset, then each scope keeps its own rows', async () => {
    const { h, requestId } = await setup();
    const where = { workspaceId: h.workspaceId, elementId: requestId };
    for (const scope of ['global', 'collection'] as const) {
      const saved = await h.call('variables.saveScope', { ...where, scope, variables: [variable('v', 'x', 'y')] });
      expect(saved).toMatchObject({ ok: true, variables: [{ name: 'v' }] });
      expect(await h.call('variables.scope', { ...where, scope, action: 'get' })).toMatchObject({
        ok: true,
        variables: [{ currentValue: 'y' }],
      });
      expect(await h.call('variables.scope', { ...where, scope, action: 'persistAll' })).toMatchObject({
        variables: [{ initialValue: 'y', currentValue: 'y' }],
      });
      await h.call('variables.saveScope', { ...where, scope, variables: [variable('v', 'x', 'y')] });
      expect(await h.call('variables.scope', { ...where, scope, action: 'resetAll' })).toMatchObject({
        variables: [{ initialValue: 'x', currentValue: 'x' }],
      });
    }
  });

  it('Given a scope that does not exist or bad names, when saved or read, then it is refused', async () => {
    const { h, requestId } = await setup();
    expect(await h.call('variables.scope', { scope: 'global', action: 'get' })).toEqual({
      ok: false,
      problem: 'NO_SCOPE',
    });
    expect(await h.call('variables.scope', { workspaceId: h.workspaceId, scope: 'collection', action: 'get' })).toEqual(
      {
        ok: false,
        problem: 'NO_SCOPE',
      },
    );
    expect(await h.call('variables.saveScope', { scope: 'global', variables: [] })).toEqual({
      ok: false,
      problem: 'NO_SCOPE',
    });
    expect(
      await h.call('variables.saveScope', {
        workspaceId: h.workspaceId,
        elementId: requestId,
        scope: 'global',
        variables: [variable('a b', '1')],
      }),
    ).toEqual({ ok: false, problem: 'NAME_INVALID' });
    expect(
      await h.call('variables.saveScope', {
        workspaceId: h.workspaceId,
        scope: 'global',
        variables: [variable('a', '1'), variable('a', '2')],
      }),
    ).toEqual({ ok: false, problem: 'NAME_TAKEN' });
  });
});

describe('environments in a request', () => {
  const message = (workspaceId: string, elementId: string, environmentId?: string): SendInputMessage => ({
    requestId: 'r',
    method: 'GET',
    url: '{{host}}/x',
    headers: [],
    workspaceId,
    elementId,
    ...(environmentId === undefined ? {} : { environmentId }),
  });

  it('Given the selected environment, when a request is resolved, then its variables are used; a pinned environment of the collection wins', async () => {
    const { h, collectionId, requestId } = await setup();
    const services = h.services.variableServices;
    const make = async (name: string, host: string): Promise<string> => {
      const created = (await h.call('environments.change', {
        action: 'create',
        workspaceId: h.workspaceId,
        name,
      })) as unknown as { changedId: string };
      await h.call('environments.change', {
        action: 'saveVariables',
        id: created.changedId,
        variables: [variable('host', host)],
      });
      return created.changedId;
    };
    const staging = await make('Staging', 'staging.test');
    const prod = await make('Prod', 'prod.test');
    const resolve = createMessageResolver(services);
    expect(resolve(message(h.workspaceId, requestId, staging)).value.url).toBe('staging.test/x');
    expect(resolve(message(h.workspaceId, requestId)).value.url).toBe('{{host}}/x');
    await h.call('environments.pin', { collectionId, environmentId: prod });
    expect(resolve(message(h.workspaceId, requestId, staging)).value.url).toBe('prod.test/x');
  });
});

describe('scopes that fail', () => {
  const saved = { scope: 'collection', workspaceId: 'w', elementId: 'x', variables: [] } as const;

  it('Given a collection the store does not know, when its table is saved, then it is refused as having no scope', async () => {
    const h = await collectionHarness();
    registerEnvironmentChannels(h.router, { ...h.services.variableServices, collectionOf: () => 'ghost' });
    expect(await h.call('variables.saveScope', { ...saved, workspaceId: h.workspaceId })).toEqual({
      ok: false,
      problem: 'NO_SCOPE',
    });
  });

  it('Given a failure that is not a refusal, when a table is saved, then it is not turned into an answer', async () => {
    const h = await collectionHarness();
    const services = h.services.variableServices;
    registerEnvironmentChannels(h.router, {
      ...services,
      variables: Object.assign(Object.create(services.variables) as typeof services.variables, {
        replace: () => {
          throw new Error('disk gone');
        },
      }),
    });
    const answer = await h.call('variables.saveScope', { ...saved, scope: 'global', workspaceId: h.workspaceId });
    expect(answer).toBeUndefined();
  });
});

describe('protected environments', () => {
  it('Given an environment, when it is marked protected and unmarked, then the list says so; an unknown id is refused', async () => {
    const { h } = await setup();
    const created = (await h.call('environments.change', {
      action: 'create',
      workspaceId: h.workspaceId,
      name: 'Prod',
    })) as unknown as { changedId: string };
    const marked = (await h.call('environments.change', {
      action: 'protected',
      id: created.changedId,
      value: true,
    })) as unknown as { environments: { protected: boolean }[] };
    expect(marked.environments.map((e) => e.protected)).toEqual([true]);
    expect(await h.call('environments.list', { workspaceId: h.workspaceId })).toMatchObject({
      environments: [{ protected: true }],
    });
    const cleared = (await h.call('environments.change', {
      action: 'protected',
      id: created.changedId,
      value: false,
    })) as unknown as { environments: { protected: boolean }[] };
    expect(cleared.environments.map((e) => e.protected)).toEqual([false]);
    expect(await h.call('environments.change', { action: 'protected', id: 'nope', value: true })).toEqual({
      ok: false,
      problem: 'NOT_FOUND',
    });
  });
});
