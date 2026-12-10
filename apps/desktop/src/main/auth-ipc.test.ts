import type { SendInput } from '@api-client/execution';
import { Router } from '@api-client/ipc';
import { describe, expect, it, vi } from 'vitest';
import { registerAuthChannels, registerKeyFileChannel, createAuthResolver } from './auth-ipc.js';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { registerExecution, type ExecutionHost } from './execution-ipc.js';
import type { ExecutorClient } from './executor/client.js';
import { ResponseBodies } from './response-bodies.js';
import { createMessageResolver, registerVariableChannels } from './variables-ipc.js';

const BEARER = (token: string): { type: string; fields: Record<string, string> } => ({
  type: 'bearer',
  fields: { token },
});
const INHERIT = { type: 'inherit', fields: {} };

interface Rig {
  readonly h: CollectionHarness;
  readonly collection: string;
  readonly folder: string;
  readonly request: string;
}

async function rig(): Promise<Rig> {
  const h = await collectionHarness();
  registerCollectionChannels(h.router, h.services, () => 'Ann');
  registerVariableChannels(h.router, h.services.variableServices);
  registerAuthChannels(h.router, h.services.auth);
  const id = async (request: unknown): Promise<string> =>
    ((await h.call('collections.change', request)) as unknown as { value: { id: string } }).value.id;
  const collection = (
    (await h.call('collections.create', { workspaceId: h.workspaceId, name: 'Shop' })) as unknown as {
      value: { id: string };
    }
  ).value.id;
  const folder = await id({ action: 'addFolder', parentId: collection, name: 'Orders' });
  const request = await id({ action: 'addRequest', parentId: folder, name: 'List' });
  return { h, collection, folder, request };
}

const value = async (r: Rig, channel: string, request: unknown): Promise<Record<string, unknown>> => {
  const reply: unknown = await r.h.call(channel, request);
  return reply as Record<string, unknown>;
};

describe('the authorization channels', () => {
  it('Given the dropdown is opened, then every type is listed with help and a link, and only the usable ones are available', async () => {
    const r = await rig();
    const { types } = (await value(r, 'auth.types', {})) as unknown as {
      types: { id: string; label: string; help: string; helpUrl: string; available: boolean; inheritOnly?: boolean }[];
    };
    expect(types).toHaveLength(14);
    expect(types[0]).toMatchObject({ id: 'inherit', label: 'Inherit auth from parent', inheritOnly: true });
    expect(types.filter((type) => type.available).map((type) => type.id)).toEqual([
      'inherit',
      'none',
      'apikey',
      'bearer',
      'jwt',
      'basic',
      'asap',
    ]);
    for (const type of types) expect(type.helpUrl).toMatch(/^https:/);
  });

  it('Given an element without stored auth, then it inherits; a saved config is read back and "inherit" clears it', async () => {
    const r = await rig();
    expect(await value(r, 'auth.get', { ownerId: r.collection })).toEqual({ config: INHERIT });
    const where = { ownerId: r.collection, workspaceId: r.h.workspaceId };
    expect(await value(r, 'auth.set', { ...where, config: BEARER('abc') })).toEqual({
      ok: true,
      config: BEARER('abc'),
    });
    expect(await value(r, 'auth.get', { ownerId: r.collection })).toEqual({ config: BEARER('abc') });
    expect(await value(r, 'auth.set', { ...where, config: INHERIT })).toEqual({ ok: true, config: INHERIT });
    expect(await value(r, 'auth.get', { ownerId: r.collection })).toEqual({ config: INHERIT });
  });

  it('Given a configuration that cannot be used, then it is refused with a message and nothing is stored', async () => {
    const r = await rig();
    const where = { ownerId: r.collection, workspaceId: r.h.workspaceId };
    const refused = await value(r, 'auth.set', { ...where, config: { type: 'oauth2', fields: {} } });
    expect(refused).toMatchObject({ ok: false, message: expect.stringContaining('not available') as string });
    expect(await value(r, 'auth.get', { ownerId: r.collection })).toEqual({ config: INHERIT });
  });

  it('Given a failure that is not an authorization problem, then it is not turned into a message', async () => {
    const r = await rig();
    const bad = { ownerId: r.collection, workspaceId: 'no-such-workspace', config: BEARER('x') };
    const reply = (await r.h.router.handle('auth.set', 'app://bundle/', bad)) as { ok: boolean };
    expect(reply.ok).toBe(false);
    expect(await value(r, 'auth.get', { ownerId: r.collection })).toEqual({ config: INHERIT });
  });

  it('Given a collection with Bearer and a request that inherits, then the tab names the parent and previews the header', async () => {
    const r = await rig();
    await value(r, 'auth.set', { ownerId: r.collection, workspaceId: r.h.workspaceId, config: BEARER('{{token}}') });
    expect(await value(r, 'auth.effective', { own: INHERIT, elementId: r.request })).toEqual({
      source: 'ancestor',
      provider: { id: r.collection, name: 'Shop', kind: 'collection' },
      headers: [{ name: 'Authorization', value: 'Bearer {{token}}' }],
    });
  });

  it('Given the request chooses another type, then it overrides the parent; given none above, then nobody provides', async () => {
    const r = await rig();
    await value(r, 'auth.set', { ownerId: r.collection, workspaceId: r.h.workspaceId, config: BEARER('parent') });
    expect(await value(r, 'auth.effective', { own: BEARER('mine'), elementId: r.request })).toEqual({
      source: 'own',
      headers: [{ name: 'Authorization', value: 'Bearer mine' }],
    });
    expect(await value(r, 'auth.effective', { own: INHERIT })).toEqual({ source: 'none', headers: [] });
  });

  it('Given a provider that no longer exists, then the source is still reported without a name', async () => {
    const r = await rig();
    await value(r, 'auth.set', { ownerId: 'gone', workspaceId: r.h.workspaceId, config: BEARER('x') });
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerAuthChannels(router, { ...r.h.services.auth, ancestorsOf: () => ['gone'] });
    const reply = (await router.handle('auth.effective', 'app://bundle/', { own: INHERIT, elementId: r.request })) as {
      value: Record<string, unknown>;
    };
    expect(reply.value).toEqual({ source: 'ancestor', headers: [{ name: 'Authorization', value: 'Bearer x' }] });
  });
});

describe('the private key file dialog', () => {
  const answer = async (host: Pick<ExecutionHost, 'chooseFiles' | 'readFile'>): Promise<unknown> => {
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerKeyFileChannel(router, host as ExecutionHost);
    return ((await router.handle('auth.chooseKeyFile', 'app://bundle/', {})) as { value: unknown }).value;
  };

  it('Given a file is chosen, then its text is the answer; given the dialog is cancelled, then there is none', async () => {
    const read = vi.fn(() => Promise.resolve(new TextEncoder().encode('text of a key file')));
    expect(await answer({ chooseFiles: () => Promise.resolve(['/keys/a.pem']), readFile: read })).toEqual({
      text: 'text of a key file',
    });
    expect(read).toHaveBeenCalledWith('/keys/a.pem');
    expect(await answer({ chooseFiles: () => Promise.resolve([]), readFile: read })).toEqual({});
    expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('sending with authorization', () => {
  const host: ExecutionHost = {
    readFile: () => Promise.resolve(new Uint8Array()),
    boundary: () => 'b',
    emit: () => undefined,
    chooseSavePath: () => Promise.resolve(undefined),
    copyFile: () => Promise.resolve(),
    chooseDirectory: () => Promise.resolve(undefined),
    chooseFiles: () => Promise.resolve([]),
    writeBodyFile: () => Promise.resolve('/tmp/x'),
  };

  async function send(r: Rig, message: Record<string, unknown>): Promise<SendInput> {
    let seen: SendInput | undefined;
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
      () => Promise.resolve(),
      createMessageResolver(r.h.services.variableServices),
      undefined,
      createAuthResolver(r.h.services.auth),
    );
    await router.handle('execution.send', 'app://bundle/', {
      requestId: 'r1',
      method: 'GET',
      url: 'https://x.test/',
      headers: [],
      workspaceId: r.h.workspaceId,
      ...message,
    });
    if (seen === undefined) throw new Error('The request was not sent.');
    return seen;
  }

  it('Given a collection with Bearer {{token}} and a request that inherits, then the send carries the parent auth with the value put in', async () => {
    const r = await rig();
    const where = { workspaceId: r.h.workspaceId, elementId: r.request };
    await r.h.call('variables.create', { ...where, scope: 'collection', name: 'token', value: 'secret-1' });
    await value(r, 'auth.set', { ownerId: r.collection, workspaceId: r.h.workspaceId, config: BEARER('{{token}}') });
    const input = await send(r, { elementId: r.request, auth: INHERIT });
    expect(input.auth).toEqual(BEARER('secret-1'));
  });

  it('Given a JWT payload with {{user}}, then the value is put in before the token is signed', async () => {
    const r = await rig();
    const where = { workspaceId: r.h.workspaceId, elementId: r.request };
    await r.h.call('variables.create', { ...where, scope: 'collection', name: 'user', value: 'ann' });
    const jwt = { type: 'jwt', fields: { secret: 's', payload: '{"user":"{{user}}"}' } };
    const input = await send(r, { elementId: r.request, auth: jwt });
    expect(input.auth).toEqual({ type: 'jwt', fields: { secret: 's', payload: '{"user":"ann"}' } });
    const effective = await value(r, 'auth.effective', { own: jwt, elementId: r.request });
    expect((effective as { headers: { value: string }[] }).headers[0]?.value).toMatch(/^Bearer ey/);
  });

  it('Given the request overrides the parent, then its own auth is sent', async () => {
    const r = await rig();
    await value(r, 'auth.set', { ownerId: r.collection, workspaceId: r.h.workspaceId, config: BEARER('parent') });
    expect((await send(r, { elementId: r.request, auth: BEARER('mine') })).auth).toEqual(BEARER('mine'));
  });

  it('Given the window sent no auth for a saved request, then the stored auth of the request is used', async () => {
    const r = await rig();
    await value(r, 'auth.set', { ownerId: r.request, workspaceId: r.h.workspaceId, config: BEARER('stored') });
    expect((await send(r, { elementId: r.request })).auth).toEqual(BEARER('stored'));
  });

  it('Given No Auth, nothing to inherit, or no saved request, then the send carries no authorization', async () => {
    const r = await rig();
    await value(r, 'auth.set', { ownerId: r.collection, workspaceId: r.h.workspaceId, config: BEARER('parent') });
    expect(await send(r, { elementId: r.request, auth: { type: 'none', fields: {} } })).not.toHaveProperty('auth');
    expect(await send(r, { auth: INHERIT })).not.toHaveProperty('auth');
    expect(await send(r, {})).not.toHaveProperty('auth');
    expect(await send(r, { auth: BEARER('draft') })).toHaveProperty('auth', BEARER('draft'));
  });
});
