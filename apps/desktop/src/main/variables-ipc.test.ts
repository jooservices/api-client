import type { SendInput } from '@api-client/execution';
import { Router } from '@api-client/ipc';
import { Environments, Variables, type EnvironmentStore, type ScopeVariableStore } from '@api-client/variables';
import { describe, expect, it, vi } from 'vitest';
import type { SendInputMessage } from '../shared/execution-channels.js';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { registerExecution, type ExecutionHost, type SendNotes } from './execution-ipc.js';
import type { ExecutorClient } from './executor/client.js';
import { ResponseBodies } from './response-bodies.js';
import { createMaskingResolver, createMessageResolver, registerVariableChannels } from './variables-ipc.js';

/** No environment exists; for the tests that build their own services. */
const noEnvironments = new Environments({
  store: {
    list: () => [],
    get: () => undefined,
    save: () => undefined,
    remove: () => undefined,
    pinOf: () => undefined,
    setPin: () => undefined,
  } satisfies EnvironmentStore,
  newId: () => 'e',
});

interface Setup {
  readonly h: CollectionHarness;
  readonly request: string;
}

async function setup(): Promise<Setup> {
  const h = await collectionHarness();
  registerCollectionChannels(h.router, h.services, () => 'Ann');
  registerVariableChannels(h.router, h.services.variableServices);
  const created = (await h.call('collections.create', { workspaceId: h.workspaceId, name: 'C' })) as unknown as {
    value: { id: string };
  };
  const added = (await h.call('collections.change', {
    action: 'addRequest',
    parentId: created.value.id,
    name: 'R',
  })) as unknown as { value: { id: string } };
  return { h, request: added.value.id };
}

describe('variable channels', () => {
  it('Given a workspace and a saved request, when the scopes are asked, then each scope that exists is offered', async () => {
    const { h, request } = await setup();
    expect(await h.call('variables.scopes', { workspaceId: h.workspaceId, elementId: request })).toEqual({
      global: true,
      collection: true,
    });
    expect(await h.call('variables.scopes', { workspaceId: h.workspaceId })).toEqual({
      global: true,
      collection: false,
    });
    expect(await h.call('variables.scopes', {})).toEqual({ global: false, collection: false });
  });

  it('Given variables created in the global and the collection scopes, when texts are checked, then only the names without a value are reported', async () => {
    const { h, request } = await setup();
    const where = { workspaceId: h.workspaceId, elementId: request };
    expect(
      await h.call('variables.create', { ...where, scope: 'global', name: 'host', value: 'api.test' }),
    ).toMatchObject({
      ok: true,
      variable: { name: 'host', initialValue: 'api.test', currentValue: 'api.test', enabled: true },
    });
    expect(
      await h.call('variables.create', { ...where, scope: 'collection', name: 'token', value: 'abc' }),
    ).toMatchObject({
      ok: true,
    });
    expect(
      await h.call('variables.check', { ...where, texts: ['{{host}}/{{token}}', '{{nope}} {{ $guid }}'] }),
    ).toEqual({
      undefinedNames: ['nope'],
    });
    expect(await h.call('variables.check', { workspaceId: h.workspaceId, texts: ['{{host}} {{token}}'] })).toEqual({
      undefinedNames: ['token'],
    });
  });

  it('Given a name that is not valid or already used or a scope that does not exist, when a variable is created, then the reason is given', async () => {
    const { h, request } = await setup();
    const where = { workspaceId: h.workspaceId, elementId: request };
    await h.call('variables.create', { ...where, scope: 'global', name: 'a', value: '1' });
    expect(await h.call('variables.create', { ...where, scope: 'global', name: 'a', value: '2' })).toEqual({
      ok: false,
      problem: 'NAME_TAKEN',
    });
    expect(await h.call('variables.create', { ...where, scope: 'global', name: 'a b', value: '2' })).toEqual({
      ok: false,
      problem: 'NAME_INVALID',
    });
    expect(
      await h.call('variables.create', { workspaceId: h.workspaceId, scope: 'collection', name: 'x', value: '1' }),
    ).toEqual({ ok: false, problem: 'NO_SCOPE' });
    expect(await h.call('variables.create', { elementId: request, scope: 'global', name: 'x', value: '1' })).toEqual({
      ok: false,
      problem: 'NO_SCOPE',
    });
  });

  it('Given a collection that was deleted behind the request, when a variable is created in it, then it is refused as having no scope', async () => {
    const { UnknownScopeError } = await import('@api-client/workspaces');
    const ghost: ScopeVariableStore = {
      list: () => [],
      save: () => {
        throw new UnknownScopeError();
      },
    };
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerVariableChannels(router, {
      variables: new Variables(ghost),
      environments: noEnvironments,
      collectionOf: () => 'ghost',
    });
    const reply = (await router.handle('variables.create', 'app://bundle/', {
      elementId: 'e',
      scope: 'collection',
      name: 'x',
      value: '1',
    })) as { value: unknown };
    expect(reply.value).toEqual({ ok: false, problem: 'NO_SCOPE' });
  });

  it('Given an error that is not about the variable, when a variable is created, then it is not hidden', async () => {
    const broken: ScopeVariableStore = {
      list: () => [],
      save: () => {
        throw new Error('disk full');
      },
    };
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerVariableChannels(router, {
      variables: new Variables(broken),
      environments: noEnvironments,
      collectionOf: () => undefined,
    });
    const reply = (await router.handle('variables.create', 'app://bundle/', {
      workspaceId: 'w',
      scope: 'global',
      name: 'x',
      value: '1',
    })) as { ok: boolean; code?: string };
    expect(reply.ok).toBe(false);
    expect(reply.code).toBe('HANDLER_FAILED');
  });
});

describe('sending with variables', () => {
  const host: ExecutionHost = {
    readFile: (path) => Promise.resolve(new TextEncoder().encode(`file:${path}`)),
    boundary: () => 'b',
    emit: () => undefined,
    chooseSavePath: () => Promise.resolve(undefined),
    copyFile: () => Promise.resolve(),
    chooseFiles: () => Promise.resolve([]),
    chooseDirectory: () => Promise.resolve(undefined),
    writeBodyFile: () => Promise.resolve('/tmp/x'),
  };

  async function send(message: SendInputMessage): Promise<{ input: SendInput; notes: SendNotes }> {
    const { h, request } = await setup();
    const where = { workspaceId: h.workspaceId, elementId: request };
    await h.call('variables.create', { ...where, scope: 'global', name: 'host', value: 'api.test' });
    await h.call('variables.create', { ...where, scope: 'collection', name: 'host', value: 'collection.test' });
    await h.call('variables.create', { ...where, scope: 'global', name: 'file', value: '/tmp/a.bin' });
    let seen: SendInput | undefined;
    let seenNotes: SendNotes | undefined;
    const executor = {
      send: (input: SendInput) => {
        seen = input;
        return Promise.resolve({ requestId: input.requestId, outcome: 'cancelled' as const });
      },
      cancel: () => false,
    } as unknown as ExecutorClient;
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerExecution(
      router,
      executor,
      host,
      new ResponseBodies(),
      (_message, _result, _input, notes) => {
        seenNotes = notes;
        return Promise.resolve();
      },
      createMessageResolver(h.services.variableServices),
    );
    await router.handle('execution.send', 'app://bundle/', { ...message, ...where });
    if (seen === undefined || seenNotes === undefined) throw new Error('The request was not sent.');
    return { input: seen, notes: seenNotes };
  }

  it('Given {{name}} in the URL, headers and a raw body, when sent, then each is substituted from the active scopes and a missing name is reported', async () => {
    const { input, notes } = await send({
      requestId: 'r1',
      method: 'POST',
      url: 'https://{{host}}/x?q={{missing}}',
      headers: [{ name: 'X-Host', value: '{{host}}' }],
      body: {
        schemaVersion: 1,
        mode: 'raw',
        language: 'text',
        text: 'to {{host}}',
        allowComments: false,
      },
    });
    expect(input.url).toBe('https://collection.test/x?q={{missing}}');
    expect(input.headers).toContainEqual({ name: 'X-Host', value: 'collection.test' });
    expect(new TextDecoder().decode(input.body)).toBe('to collection.test');
    expect(notes.report.undefinedNames).toEqual(['missing']);
    expect(notes.resolved.url).toBe('https://collection.test/x?q={{missing}}');
  });

  it('Given a variable in the path of a binary body, when sent, then the file of the substituted path is read', async () => {
    const { input } = await send({
      requestId: 'r2',
      method: 'POST',
      url: 'https://x.test',
      headers: [],
      body: { schemaVersion: 1, mode: 'binary', path: '{{file}}' },
    });
    expect(new TextDecoder().decode(input.body)).toBe('file:/tmp/a.bin');
  });

  it('Given {{$randomEmail}} in a raw body, when sent twice, then two different valid emails are generated and nothing is undefined', async () => {
    const message: SendInputMessage = {
      requestId: 'r3',
      method: 'POST',
      url: 'https://x.test',
      headers: [],
      body: {
        schemaVersion: 1,
        mode: 'raw',
        language: 'json',
        text: '{"email":"{{$randomEmail}}"}',
        allowComments: false,
      },
    };
    const first = JSON.parse(new TextDecoder().decode((await send(message)).input.body)) as { email: string };
    const second = JSON.parse(new TextDecoder().decode((await send(message)).input.body)) as { email: string };
    expect(first.email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    expect(second.email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
    expect(first.email).not.toBe(second.email);
  });
});

describe('sending without a variables service', () => {
  it('Given no resolver, when a request with {{name}} is sent, then it goes as written and nothing is reported', async () => {
    let seenUrl = '';
    let seenNotes: SendNotes | undefined;
    const executor = {
      send: (input: SendInput) => {
        seenUrl = input.url;
        return Promise.resolve({ requestId: input.requestId, outcome: 'cancelled' as const });
      },
      cancel: () => false,
    } as unknown as ExecutorClient;
    const host: ExecutionHost = {
      readFile: () => Promise.resolve(new Uint8Array()),
      boundary: () => 'b',
      emit: () => undefined,
      chooseSavePath: () => Promise.resolve(undefined),
      copyFile: () => Promise.resolve(),
      chooseFiles: () => Promise.resolve([]),
      chooseDirectory: () => Promise.resolve(undefined),
      writeBodyFile: () => Promise.resolve('/tmp/x'),
    };
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerExecution(router, executor, host, new ResponseBodies(), (_m, _r, _i, notes) => {
      seenNotes = notes;
      return Promise.resolve();
    });
    await router.handle('execution.send', 'app://bundle/', {
      requestId: 'r1',
      method: 'GET',
      url: 'https://{{host}}/x',
      headers: [],
    });
    expect(seenUrl).toBe('https://{{host}}/x');
    expect(seenNotes?.report).toEqual({ undefinedNames: [], cycles: [] });
  });
});

describe('variables overview and value changes', () => {
  type Effective = { name: string; scope: string; value: string }[];
  const overview = async (h: CollectionHarness, where: object): Promise<Effective> =>
    ((await h.call('variables.overview', where)) as unknown as { effective: Effective }).effective;

  it('Given variables in two scopes and dynamic names, when the overview is asked, then each name has its winning scope, the scopes are listed and the dynamic names are offered', async () => {
    const { h, request } = await setup();
    const where = { workspaceId: h.workspaceId, elementId: request };
    await h.call('variables.create', { ...where, scope: 'global', name: 'host', value: 'global.test' });
    await h.call('variables.create', { ...where, scope: 'collection', name: 'host', value: 'collection.test' });
    registerVariableChannels(h.router, {
      ...h.services.variableServices,
      dynamic: () => [{ name: '$guid', description: 'A guid' }],
    });
    const reply = (await h.call('variables.overview', where)) as unknown as {
      effective: Effective;
      scopes: { scope: string }[];
      dynamic: { name: string }[];
    };
    expect(reply.effective).toEqual([
      expect.objectContaining({ name: 'host', scope: 'collection', value: 'collection.test' }),
    ]);
    expect(reply.scopes.map((listing) => listing.scope)).toEqual(['collection', 'global']);
    expect(reply.dynamic).toEqual([{ name: '$guid', description: 'A guid' }]);
  });

  it('Given no dynamic provider, when the overview is asked, then no dynamic name is offered', async () => {
    const { h } = await setup();
    const { variables, environments, collectionOf } = h.services.variableServices;
    registerVariableChannels(h.router, { variables, environments, collectionOf });
    expect(await h.call('variables.overview', { workspaceId: h.workspaceId })).toEqual({
      effective: [],
      scopes: [],
      dynamic: [],
    });
  });

  it('Given variables in the global and the collection scopes, when their current values change, then the winner of the name takes the new value and the initial value stays', async () => {
    const { h, request } = await setup();
    const where = { workspaceId: h.workspaceId, elementId: request };
    await h.call('variables.create', { ...where, scope: 'global', name: 'a', value: 'g' });
    await h.call('variables.create', { ...where, scope: 'collection', name: 'b', value: 'c' });
    expect(await h.call('variables.setValue', { ...where, name: 'a', value: 'g2' })).toEqual({ ok: true });
    expect(await h.call('variables.setValue', { ...where, name: 'b', value: 'c2' })).toEqual({ ok: true });
    expect(await overview(h, where)).toEqual([
      expect.objectContaining({ name: 'b', scope: 'collection', value: 'c2' }),
      expect.objectContaining({ name: 'a', scope: 'global', value: 'g2' }),
    ]);
    const listing = (await h.call('variables.overview', where)) as unknown as {
      scopes: { variables: { name: string; initialValue: string }[] }[];
    };
    expect(listing.scopes.flatMap((s) => s.variables.map((v) => [v.name, v.initialValue]))).toEqual([
      ['b', 'c'],
      ['a', 'g'],
    ]);
  });

  it('Given an environment variable, when its current value changes, then the environment holds the new value', async () => {
    const { h, request } = await setup();
    const { environments } = h.services.variableServices;
    const environment = environments.create(h.workspaceId, 'Staging');
    environments.saveVariables(environment.id, [
      { name: 'token', initialValue: 'i', currentValue: 'i', enabled: true, description: '', type: 'default' },
    ]);
    const where = { workspaceId: h.workspaceId, elementId: request, environmentId: environment.id };
    expect(await h.call('variables.setValue', { ...where, name: 'token', value: 'changed' })).toEqual({ ok: true });
    expect(environments.get(environment.id)?.variables[0]).toMatchObject({
      initialValue: 'i',
      currentValue: 'changed',
    });
  });

  it('Given a name that no scope defines, a request without scopes or an environment that lacks the name, when a value is set, then it is refused as unknown', async () => {
    const { h, request } = await setup();
    const where = { workspaceId: h.workspaceId, elementId: request };
    expect(await h.call('variables.setValue', { ...where, name: 'nope', value: 'x' })).toEqual({
      ok: false,
      problem: 'UNKNOWN',
    });
    const environment = h.services.variableServices.environments.create(h.workspaceId, 'Empty');
    expect(
      await h.call('variables.setValue', { ...where, environmentId: environment.id, name: 'nope', value: 'x' }),
    ).toEqual({ ok: false, problem: 'UNKNOWN' });
    expect(await h.call('variables.setValue', { name: 'nope', value: 'x' })).toEqual({ ok: false, problem: 'UNKNOWN' });
  });
});

describe('the masking resolver', () => {
  const secret = {
    name: 'token',
    initialValue: 'abc',
    currentValue: 'abc',
    enabled: true,
    description: '',
    type: 'secret' as const,
  };
  const host = { ...secret, name: 'host', initialValue: 'a.test', currentValue: 'a.test', type: 'default' as const };
  const store: ScopeVariableStore = { list: () => [secret, host], save: () => undefined };
  const services = { variables: new Variables(store), environments: noEnvironments, collectionOf: () => undefined };
  const message = { requestId: 'r', method: 'GET', url: 'https://{{host}}/?t={{token}}', headers: [] };

  it('Given a mask, when a message is resolved, then a secret variable gives the mask and the others their values', () => {
    const resolve = createMaskingResolver(services);
    expect(resolve({ ...message, workspaceId: 'w' }, '********').value.url).toBe('https://a.test/?t=********');
  });

  it('Given no mask, when a message is resolved, then every variable gives its value', () => {
    const resolve = createMaskingResolver(services);
    expect(resolve({ ...message, workspaceId: 'w' }, undefined).value.url).toBe('https://a.test/?t=abc');
  });
});
