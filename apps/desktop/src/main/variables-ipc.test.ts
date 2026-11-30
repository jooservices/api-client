import type { SendInput } from '@api-client/execution';
import { Router } from '@api-client/ipc';
import { Variables, type ScopeVariableStore } from '@api-client/variables';
import { describe, expect, it, vi } from 'vitest';
import type { SendInputMessage } from '../shared/execution-channels.js';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { registerExecution, type ExecutionHost, type SendNotes } from './execution-ipc.js';
import type { ExecutorClient } from './executor/client.js';
import { ResponseBodies } from './response-bodies.js';
import { createMessageResolver, registerVariableChannels } from './variables-ipc.js';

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
    registerVariableChannels(router, { variables: new Variables(ghost), collectionOf: () => 'ghost' });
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
    registerVariableChannels(router, { variables: new Variables(broken), collectionOf: () => undefined });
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
