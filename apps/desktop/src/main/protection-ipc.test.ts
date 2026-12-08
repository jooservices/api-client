import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProtocolRegistry, SendRequest, SkipToday, type ExecutionEvent, type SendInput } from '@api-client/execution';
import { FileBodySinks } from '@api-client/execution/adapters';
import { Router } from '@api-client/ipc';
import { ConsoleService } from '@api-client/scripting';
import { describe, expect, it, vi } from 'vitest';
import type { SendInputMessage } from '../shared/execution-channels.js';
import { collectionHarness, type CollectionHarness } from './collections-harness.js';
import { registerCollectionChannels } from './collections-ipc.js';
import { createConsoleObserver } from './console-ipc.js';
import { registerEnvironmentChannels } from './environments-ipc.js';
import { registerExecution, type ExecutionHost } from './execution-ipc.js';
import type { ExecutorClient } from './executor/client.js';
import { createProtectionResolver, registerProtectionChannels } from './protection-ipc.js';
import { ResponseBodies } from './response-bodies.js';
import { createMessageResolver } from './variables-ipc.js';

interface Setup {
  readonly h: CollectionHarness;
  readonly request: string;
  readonly skip: SkipToday;
  readonly clock: { now: Date };
  readonly productionId: string;
  readonly stagingId: string;
}

async function setup(): Promise<Setup> {
  const h = await collectionHarness();
  registerCollectionChannels(h.router, h.services, () => 'Ann');
  registerEnvironmentChannels(h.router, h.services.variableServices);
  const clock = { now: new Date(2026, 10, 30, 9, 0) };
  const skip = new SkipToday();
  registerProtectionChannels(h.router, { variables: h.services.variableServices, skip, now: () => clock.now });
  const created = (await h.call('collections.create', { workspaceId: h.workspaceId, name: 'C' })) as unknown as {
    value: { id: string };
  };
  const added = (await h.call('collections.change', {
    action: 'addRequest',
    parentId: created.value.id,
    name: 'R',
  })) as unknown as { value: { id: string } };
  const { environments } = h.services.variableServices;
  const production = environments.create(h.workspaceId, 'Production');
  environments.setProtected(production.id, true);
  const staging = environments.create(h.workspaceId, 'Staging');
  return { h, request: added.value.id, skip, clock, productionId: production.id, stagingId: staging.id };
}

describe('protection questions', () => {
  it('Given a protected environment, when a POST is checked, then the person is asked and the environment is named', async () => {
    const { h, productionId } = await setup();
    expect(
      await h.call('execution.protectionCheck', {
        method: 'POST',
        protectionKey: 'k',
        workspaceId: h.workspaceId,
        environmentId: productionId,
      }),
    ).toEqual({ ask: true, environmentName: 'Production' });
  });

  it('Given a protected environment, when a GET is checked, then nobody is asked; a GET labelled "writes data" is asked', async () => {
    const { h, productionId } = await setup();
    const where = { protectionKey: 'k', workspaceId: h.workspaceId, environmentId: productionId };
    expect(await h.call('execution.protectionCheck', { method: 'GET', ...where })).toEqual({
      ask: false,
      environmentName: 'Production',
    });
    expect(await h.call('execution.protectionCheck', { method: 'GET', writesData: true, ...where })).toMatchObject({
      ask: true,
    });
  });

  it('Given an environment that is not protected or none at all, when a DELETE is checked, then nobody is asked', async () => {
    const { h, stagingId } = await setup();
    expect(
      await h.call('execution.protectionCheck', { method: 'DELETE', protectionKey: 'k', environmentId: stagingId }),
    ).toEqual({ ask: false });
    expect(await h.call('execution.protectionCheck', { method: 'DELETE', protectionKey: 'k' })).toEqual({ ask: false });
  });

  it('Given a pin on the collection of a saved request, when the selector shows another environment, then the pinned one decides', async () => {
    const { h, request, productionId, stagingId } = await setup();
    const { collectionOf, environments } = h.services.variableServices;
    environments.pin(String(collectionOf(request)), productionId);
    expect(
      await h.call('execution.protectionCheck', {
        method: 'PUT',
        protectionKey: request,
        workspaceId: h.workspaceId,
        elementId: request,
        environmentId: stagingId,
      }),
    ).toEqual({ ask: true, environmentName: 'Production' });
  });

  it('Given "do not ask again today", when the same request is checked the same day, then it is not asked; the next day it is', async () => {
    const { h, productionId, clock } = await setup();
    const question = { method: 'POST', protectionKey: 'req-1', environmentId: productionId };
    expect(await h.call('execution.protectionSkip', { protectionKey: 'req-1' })).toEqual({});
    expect(await h.call('execution.protectionCheck', question)).toMatchObject({ ask: false });
    expect(await h.call('execution.protectionCheck', { ...question, protectionKey: 'req-2' })).toMatchObject({
      ask: true,
    });
    clock.now = new Date(2026, 11, 1, 0, 1);
    expect(await h.call('execution.protectionCheck', question)).toMatchObject({ ask: true });
  });
});

describe('what the pipeline is told', () => {
  const message = (extra: Partial<SendInputMessage> = {}): SendInputMessage => ({
    requestId: 'r1',
    method: 'POST',
    url: 'https://api.test/x',
    headers: [],
    ...extra,
  });

  async function resolver(): Promise<{
    resolve: ReturnType<typeof createProtectionResolver>;
    s: Setup;
  }> {
    const s = await setup();
    const resolve = createProtectionResolver({
      variables: s.h.services.variableServices,
      skip: s.skip,
      now: () => s.clock.now,
    });
    return { resolve, s };
  }

  it('Given an environment that is not protected, when a send is described, then there is no protection to apply', async () => {
    const { resolve, s } = await resolver();
    expect(resolve(message({ environmentId: s.stagingId }))).toBeUndefined();
    expect(resolve(message())).toBeUndefined();
  });

  it('Given a protected environment, when a person sends without confirming, then the send is described as unconfirmed from a user', async () => {
    const { resolve, s } = await resolver();
    expect(resolve(message({ environmentId: s.productionId }))).toEqual({
      environmentName: 'Production',
      origin: 'user',
      confirmed: false,
    });
  });

  it('Given a confirmation, a skip today or a label, when a send is described, then each is carried', async () => {
    const { resolve, s } = await resolver();
    const where = { environmentId: s.productionId };
    expect(resolve(message({ ...where, protectionConfirmed: true }))?.confirmed).toBe(true);
    s.skip.skip('req-1', s.clock.now);
    expect(resolve(message({ ...where, protectionKey: 'req-1' }))?.confirmed).toBe(true);
    expect(resolve(message({ ...where, protectionKey: 'req-2' }))?.confirmed).toBe(false);
    expect(resolve(message({ ...where, writesData: true }))?.writesData).toBe(true);
  });

  it('Given a script, when it sends in a protected environment, then "not again today" does not count for it', async () => {
    const { resolve, s } = await resolver();
    s.skip.skip('req-1', s.clock.now);
    expect(resolve(message({ environmentId: s.productionId, protectionKey: 'req-1', origin: 'script' }))).toEqual({
      environmentName: 'Production',
      origin: 'script',
      confirmed: false,
    });
  });
});

describe('sending in a protected environment through the real pipeline', () => {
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

  const OK: ExecutionEvent[] = [
    { type: 'headers', statusCode: 200, statusMessage: 'OK', httpVersion: '1.1', headers: [] },
    { type: 'completed', totalMs: 3, sizeBytes: 0 },
  ];

  async function rig(): Promise<{
    s: Setup;
    router: Router;
    console_: ConsoleService;
    reached: string[];
  }> {
    const s = await setup();
    const reached: string[] = [];
    const registry = new ProtocolRegistry();
    registry.register({
      protocol: 'http',
      async *execute(context) {
        await Promise.resolve();
        reached.push(`${context.method} ${context.url}`);
        yield* OK;
      },
    });
    const sender = new SendRequest({
      registry,
      sinks: new FileBodySinks(mkdtempSync(join(tmpdir(), 'apic-protection-'))),
    });
    const executor = {
      send: (input: SendInput, onEvent: (event: ExecutionEvent) => void) => sender.execute(input, onEvent),
      cancel: () => false,
    } as unknown as ExecutorClient;
    const console_ = new ConsoleService();
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerExecution(
      router,
      executor,
      host,
      new ResponseBodies(),
      createConsoleObserver(console_, host),
      createMessageResolver(s.h.services.variableServices),
      createProtectionResolver({ variables: s.h.services.variableServices, skip: s.skip, now: () => s.clock.now }),
    );
    return { s, router, console_, reached };
  }

  const send = async (
    router: Router,
    extra: Partial<SendInputMessage>,
  ): Promise<{ outcome: string; error?: { kind: string; message: string } }> =>
    (
      (await router.handle('execution.send', 'app://bundle/', {
        requestId: 'r1',
        method: 'POST',
        url: 'https://api.test/orders',
        headers: [],
        ...extra,
      })) as unknown as { value: { outcome: string; error?: { kind: string; message: string } } }
    ).value;

  it('Given a protected environment, when a person sends a POST without confirming, then nothing leaves and the Console shows why', async () => {
    const { s, router, console_, reached } = await rig();
    const result = await send(router, { environmentId: s.productionId });
    expect(result).toMatchObject({ outcome: 'failed', error: { kind: 'protected' } });
    expect(reached).toEqual([]);
    expect(JSON.stringify(console_.list())).toContain('needs a confirmation in the protected environment');
  });

  it('Given the same send after the person confirmed, when it runs, then it reaches the network', async () => {
    const { s, router, reached } = await rig();
    const result = await send(router, { environmentId: s.productionId, protectionConfirmed: true });
    expect(result.outcome).toBe('completed');
    expect(reached).toEqual(['POST https://api.test/orders']);
  });

  it('Given a request that was skipped today, when it is sent unconfirmed, then it is sent; a GET and an unprotected environment pass too', async () => {
    const { s, router, reached } = await rig();
    s.skip.skip('req-1', s.clock.now);
    expect((await send(router, { environmentId: s.productionId, protectionKey: 'req-1' })).outcome).toBe('completed');
    expect((await send(router, { environmentId: s.productionId, method: 'GET' })).outcome).toBe('completed');
    expect((await send(router, { environmentId: s.stagingId })).outcome).toBe('completed');
    expect(reached).toHaveLength(3);
  });

  it('Given a script that sends a write in a protected environment, when it runs, then it is refused even with a confirmation and the Console reports it', async () => {
    const { s, router, console_, reached } = await rig();
    const result = await send(router, {
      environmentId: s.productionId,
      origin: 'script',
      protectionConfirmed: true,
      method: 'DELETE',
    });
    expect(result).toMatchObject({ outcome: 'failed', error: { kind: 'protected' } });
    expect(result.error?.message).toContain('A script may not send DELETE');
    expect(reached).toEqual([]);
    expect(JSON.stringify(console_.list())).toContain('A script may not send DELETE');
  });
});
