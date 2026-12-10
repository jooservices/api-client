import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '@api-client/ipc';
import type { ProxyCredentials } from '@api-client/network';
import type { KeychainStore } from '@api-client/profiles';
import type { SettingsService } from '@api-client/settings';
import { startCorpusServer, startHttpProxy, type CorpusServer, type TestProxy } from '@api-client/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createProxyCredentials, createSession, createSettings } from './composition.js';
import { registerExecution, type ExecutionHost } from './execution-ipc.js';
import { createProxyResolver, registerProxyChannels, type SystemProxyLookup } from './proxy-ipc.js';
import { ResponseBodies } from './response-bodies.js';
import { inProcessExecutor } from './test-support/in-process-executor.js';

const host = (): ExecutionHost => ({
  readFile: (path) => Promise.resolve(readFileSync(path)),
  boundary: () => 'b',
  emit: () => undefined,
  chooseSavePath: () => Promise.resolve(undefined),
  copyFile: () => Promise.resolve(),
  chooseFiles: () => Promise.resolve([]),
  chooseDirectory: () => Promise.resolve(undefined),
  writeBodyFile: () => Promise.resolve('/tmp/x'),
});

interface SendReply {
  readonly value: {
    readonly outcome: string;
    readonly error?: { readonly kind: string; readonly message: string; readonly code?: string };
  };
}

const cleanup: (() => Promise<void>)[] = [];

afterEach(async () => {
  await Promise.all(cleanup.splice(0).map((close) => close()));
});

interface Rig {
  readonly profileId: string;
  readonly dbFile: string;
  readonly settings: SettingsService;
  readonly origin: CorpusServer;
  readonly proxy: TestProxy;
  readonly lookups: string[];
  call(channel: string, request: unknown): Promise<{ ok: boolean; value?: unknown }>;
  send(): Promise<SendReply>;
  set(values: Record<string, boolean | number | string>): void;
}

interface RigOptions {
  readonly environment?: (proxy: TestProxy) => Record<string, string>;
  readonly system?: (proxy: TestProxy) => string;
  readonly proxyOptions?: Parameters<typeof startHttpProxy>[0];
}

async function rig(options: RigOptions = {}): Promise<Rig> {
  const dir = mkdtempSync(join(tmpdir(), 'apic-proxy-'));
  const dbFile = join(dir, 'app.db');
  const env = { APICLIENT_DB: dbFile };
  const session = await createSession(env, {} as unknown as KeychainStore);
  const profileId = String(session.startGuest().profile?.id);
  const settings = createSettings(env);
  const credentials = createProxyCredentials(env);
  const origin = await startCorpusServer();
  const proxy = await startHttpProxy(options.proxyOptions);
  cleanup.push(
    () => origin.close(),
    () => proxy.close(),
  );
  const lookups: string[] = [];
  const systemProxy: SystemProxyLookup = (url) => {
    lookups.push(url);
    return Promise.resolve(options.system?.(proxy) ?? 'DIRECT');
  };
  const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
  registerExecution(
    router,
    inProcessExecutor(mkdtempSync(join(tmpdir(), 'apic-proxy-bodies-'))),
    host(),
    new ResponseBodies(),
    () => Promise.resolve(),
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    createProxyResolver(settings, credentials, () => profileId, options.environment?.(proxy) ?? {}, systemProxy),
  );
  registerProxyChannels(router, credentials, () => profileId);
  let n = 0;
  const call: Rig['call'] = async (channel, request) => await router.handle(channel, 'app://bundle/', request);
  return {
    profileId,
    dbFile,
    settings,
    origin,
    proxy,
    lookups,
    call,
    set: (values) => {
      for (const [key, value] of Object.entries(values)) settings.update(profileId, key, value);
    },
    send: async () =>
      (await call('execution.send', {
        requestId: `r${String((n += 1))}`,
        method: 'GET',
        url: `${origin.baseUrl}/echo`,
        headers: [],
      })) as never,
  };
}

const custom = (proxy: TestProxy): Record<string, boolean | number | string> => ({
  'proxy.customEnabled': true,
  'proxy.host': '127.0.0.1',
  'proxy.port': proxy.port,
});

describe('the proxy of a send', () => {
  it('Given a custom proxy in the settings, when a request is sent, then it goes through the proxy', async () => {
    const r = await rig();
    r.set(custom(r.proxy));
    expect((await r.send()).value.outcome).toBe('completed');
    expect(r.proxy.seen).toEqual([`GET ${r.origin.baseUrl}/echo`]);
    expect(r.lookups).toEqual([]);
  });

  it('Given a custom proxy with authentication and a stored password, when a request is sent, then the proxy gets the credentials and the database never holds the password', async () => {
    const r = await rig({ proxyOptions: { credentials: 'ann:a-very-unusual-password' } });
    r.set({ ...custom(r.proxy), 'proxy.authEnabled': true, 'proxy.username': 'ann' });
    expect((await r.call('proxy.passwordState', {})).value).toEqual({ hasPassword: false });
    expect((await r.call('proxy.setPassword', { password: 'a-very-unusual-password' })).value).toEqual({ ok: true });
    expect((await r.call('proxy.passwordState', {})).value).toEqual({ hasPassword: true });
    expect((await r.send()).value.outcome).toBe('completed');
    expect(r.proxy.authorizations).toEqual([`Basic ${Buffer.from('ann:a-very-unusual-password').toString('base64')}`]);
    expect(readFileSync(r.dbFile).includes('a-very-unusual-password')).toBe(false);
    expect((await r.call('proxy.clearPassword', {})).value).toEqual({ cleared: true });
    expect((await r.call('proxy.passwordState', {})).value).toEqual({ hasPassword: false });
  });

  it('Given a password that is empty or too long, when it is stored, then it is refused and nothing is stored', async () => {
    const r = await rig();
    expect((await r.call('proxy.setPassword', { password: '' })).value).toEqual({ ok: false });
    expect((await r.call('proxy.setPassword', { password: 'x'.repeat(1025) })).value).toEqual({ ok: false });
    expect((await r.call('proxy.passwordState', {})).value).toEqual({ hasPassword: false });
  });

  it('Given a custom proxy that cannot be reached, when a request is sent, then the failure is typed proxy and names the proxy', async () => {
    const unused = createServer();
    await new Promise<void>((resolve) => unused.listen(0, '127.0.0.1', resolve));
    const { port } = unused.address() as AddressInfo;
    await new Promise<void>((resolve) => {
      unused.close(() => {
        resolve();
      });
    });
    const r = await rig();
    r.set({ 'proxy.customEnabled': true, 'proxy.host': '127.0.0.1', 'proxy.port': port });
    const reply = await r.send();
    expect(reply.value.outcome).toBe('failed');
    expect(reply.value.error).toMatchObject({ kind: 'proxy', code: 'PROXY_UNREACHABLE' });
    expect(reply.value.error?.message).toContain(`127.0.0.1:${String(port)}`);
  });

  it('Given the proxy variables of the environment, when a request is sent, then it goes through them', async () => {
    const r = await rig({ environment: (proxy) => ({ HTTP_PROXY: `http://127.0.0.1:${String(proxy.port)}` }) });
    expect((await r.send()).value.outcome).toBe('completed');
    expect(r.proxy.seen).toEqual([`GET ${r.origin.baseUrl}/echo`]);
  });

  it('Given the environment option off, when a request is sent, then the variables are ignored', async () => {
    const r = await rig({ environment: (proxy) => ({ HTTP_PROXY: `http://127.0.0.1:${String(proxy.port)}` }) });
    r.set({ 'proxy.useEnvironment': false, 'proxy.useSystem': false });
    expect((await r.send()).value.outcome).toBe('completed');
    expect(r.proxy.seen).toEqual([]);
    expect(r.lookups).toEqual([]);
  });

  it('Given the system proxy, when a request is sent, then the system is asked for the URL and its answer is used', async () => {
    const r = await rig({ system: (proxy) => `PROXY 127.0.0.1:${String(proxy.port)}` });
    expect((await r.send()).value.outcome).toBe('completed');
    expect(r.lookups).toEqual([`${r.origin.baseUrl}/echo`]);
    expect(r.proxy.seen).toEqual([`GET ${r.origin.baseUrl}/echo`]);
  });

  it('Given a system that answers DIRECT, when a request is sent, then it connects directly', async () => {
    const r = await rig();
    expect((await r.send()).value.outcome).toBe('completed');
    expect(r.lookups).toHaveLength(1);
    expect(r.proxy.seen).toEqual([]);
  });

  it('Given a window without an open session, when the policy is asked for, then there is none and the system is not asked', async () => {
    const lookup = vi.fn<SystemProxyLookup>(() => Promise.resolve('DIRECT'));
    const resolve = createProxyResolver(
      {} as unknown as SettingsService,
      {} as unknown as ProxyCredentials,
      () => undefined,
      {},
      lookup,
    );
    expect(await resolve('http://a.test/')).toBeUndefined();
    expect(lookup).not.toHaveBeenCalled();
  });

  it('Given a credential service that fails for another reason, when a password is stored, then the call fails and is not reported as refused', async () => {
    const broken = {
      has: () => false,
      set: () => {
        throw new Error('disk full');
      },
      clear: () => undefined,
    } as unknown as ProxyCredentials;
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerProxyChannels(router, broken, () => 'p');
    expect((await router.handle('proxy.setPassword', 'app://bundle/', { password: 'x' })).ok).toBe(false);
  });

  it('Given a password and no open session for the profile, when it is stored, then it is refused and nothing is written', async () => {
    const r = await rig();
    const env = { APICLIENT_DB: r.dbFile };
    expect(() => {
      createProxyCredentials(env).set('nobody', 'secret-words');
    }).toThrow('There is no open session to decrypt the proxy password.');
    expect(readFileSync(r.dbFile).includes('secret-words')).toBe(false);
  });
});
