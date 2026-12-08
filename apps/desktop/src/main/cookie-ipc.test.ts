import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Router } from '@api-client/ipc';
import type { CookieJarService } from '@api-client/network';
import type { KeychainStore } from '@api-client/profiles';
import type { SettingsService } from '@api-client/settings';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cookieExchange, registerCookieChannels } from './cookie-ipc.js';
import { createCookies, createSession, createSettings, createWorkspaces } from './composition.js';
import { registerExecution, type ExecutionHost } from './execution-ipc.js';
import { ExecutorClient, type Child } from './executor/client.js';
import { startWorker } from './executor/worker.js';
import { ResponseBodies } from './response-bodies.js';

const HTTP = {
  httpVersion: 'auto' as const,
  followRedirects: true,
  followOriginalMethod: false,
  followAuthorization: false,
  removeReferer: false,
  strictParser: true,
  useCookieJar: true,
  serverCipherOrder: false,
  maxRedirects: 10,
  disabledTlsProtocols: [] as const,
  cipherSuites: [] as const,
};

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

/** The real executor worker, running in this process behind the same message protocol as the utility process. */
function inProcessExecutor(bodyDirectory: string): ExecutorClient {
  return new ExecutorClient(() => {
    let toWorker: (message: { data: unknown }) => void = () => undefined;
    let fromWorker: (message: unknown) => void = () => undefined;
    startWorker(
      {
        postMessage: (message) => {
          queueMicrotask(() => {
            fromWorker(message);
          });
        },
        on: (_event, listener) => {
          toWorker = listener;
        },
      },
      bodyDirectory,
    );
    const child: Child = {
      postMessage: (message) => {
        toWorker({ data: message });
      },
      on: (event: string, listener: (message?: unknown) => void) => {
        if (event === 'message') fromWorker = listener;
      },
      kill: () => true,
    };
    return child;
  });
}

interface SendExtra {
  readonly host?: string;
  readonly workspaceId?: string;
  readonly http?: typeof HTTP;
}

interface Rig {
  readonly profileId: string;
  readonly workspaces: readonly [string, string];
  readonly settings: SettingsService;
  readonly cookies: CookieJarService;
  call(channel: string, request: unknown): Promise<{ ok: boolean; value?: unknown; code?: string }>;
  /** Sends GET to the path of the test server through the real pipeline; returns the body it answered. */
  send(path: string, extra?: SendExtra): Promise<string>;
}

let server: Server | undefined;

afterEach(() => {
  server?.closeAllConnections();
  server?.close();
  server = undefined;
});

async function cookieServer(): Promise<number> {
  server = createServer((request, response) => {
    if (request.url === '/set') response.setHeader('set-cookie', ['sid=abc; Path=/', 'theme=dark; Path=/; HttpOnly']);
    response.setHeader('content-type', 'text/plain');
    response.end(request.headers.cookie ?? '');
  });
  const listening = server;
  await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve));
  return (listening.address() as AddressInfo).port;
}

async function rig(): Promise<Rig> {
  const port = await cookieServer();
  const dir = mkdtempSync(join(tmpdir(), 'apic-cookies-'));
  const env = { APICLIENT_DB: join(dir, 'app.db') };
  const session = await createSession(env, {} as unknown as KeychainStore);
  const profileId = String(session.startGuest().profile?.id);
  const make = (name: string): string =>
    createWorkspaces(env).create(profileId, { name, description: '', template: 'blank' }).id;
  const workspaces = [make('One'), make('Two')] as const;
  const settings = createSettings(env);
  const cookies = createCookies(env);
  const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
  const executor = inProcessExecutor(mkdtempSync(join(tmpdir(), 'apic-cookie-bodies-')));
  registerExecution(
    router,
    executor,
    host,
    new ResponseBodies(),
    () => Promise.resolve(),
    undefined,
    undefined,
    undefined,
    undefined,
    cookieExchange(cookies, settings, () => profileId),
  );
  registerCookieChannels(router, cookies, settings, () => profileId);
  let n = 0;
  const call: Rig['call'] = async (channel, request) => await router.handle(channel, 'app://bundle/', request);
  return {
    profileId,
    workspaces,
    settings,
    cookies,
    call,
    send: async (path, { host: name = '127.0.0.1', ...extra } = {}) => {
      const reply = (await call('execution.send', {
        requestId: `r${String((n += 1))}`,
        method: 'GET',
        url: `http://${name}:${String(port)}${path}`,
        headers: [],
        http: HTTP,
        ...extra,
      })) as { value: { outcome: string; response?: { bodyFile: string } } };
      return readFileSync(reply.value.response?.bodyFile ?? '', 'utf8');
    },
  };
}

describe('cookies of a send', () => {
  it('Given a server that sets cookies, when the next request goes to the same host, then they are stored for the domain and sent back, and another host gets none', async () => {
    const r = await rig();
    expect(await r.send('/set')).toBe('');
    expect(await r.send('/echo')).toBe('sid=abc; theme=dark');
    expect(await r.send('/echo', { host: 'localhost' })).toBe('');
    const listed = (await r.call('cookies.list', {})).value as {
      domains: { domain: string; cookies: { name: string; httpOnly: boolean; raw: string }[] }[];
    };
    expect(listed.domains.map((domain) => domain.domain)).toEqual(['127.0.0.1']);
    expect(listed.domains[0]?.cookies.map((cookie) => [cookie.name, cookie.httpOnly])).toEqual([
      ['sid', false],
      ['theme', true],
    ]);
    expect(listed.domains[0]?.cookies[1]?.raw).toBe('theme=dark; Path=/; HttpOnly');
  });

  it('Given the cookie jar turned off in the settings, when a server sets a cookie, then it is neither stored nor sent; turned on again it works', async () => {
    const r = await rig();
    r.settings.update(r.profileId, 'request.useCookies', false);
    await r.send('/set');
    expect(await r.send('/echo')).toBe('');
    expect(r.cookies.domains(r.profileId, '')).toEqual([]);
    r.settings.update(r.profileId, 'request.useCookies', true);
    await r.send('/set');
    expect(await r.send('/echo')).toBe('sid=abc; theme=dark');
  });

  it('Given the cookie jar disabled for one request, when it is sent, then stored cookies are not sent and its own are not stored', async () => {
    const r = await rig();
    await r.send('/set');
    const off = { http: { ...HTTP, useCookieJar: false } };
    expect(await r.send('/echo', off)).toBe('');
    await r.call('cookies.deleteDomain', { domain: '127.0.0.1' });
    await r.send('/set', off);
    expect(r.cookies.domains(r.profileId, '')).toEqual([]);
  });

  it('Given two workspaces and one jar per workspace, when each sends, then their cookies are separate; with one jar for the profile they are shared', async () => {
    const r = await rig();
    const [one, two] = r.workspaces;
    r.settings.update(r.profileId, 'request.cookiesPerWorkspace', true);
    await r.send('/set', { workspaceId: one });
    expect(await r.send('/echo', { workspaceId: one })).toBe('sid=abc; theme=dark');
    expect(await r.send('/echo', { workspaceId: two })).toBe('');
    expect(await r.send('/echo')).toBe('');
    const listed = async (workspaceId: string): Promise<number> =>
      ((await r.call('cookies.list', { workspaceId })).value as { domains: unknown[] }).domains.length;
    expect([await listed(one), await listed(two)]).toEqual([1, 0]);
    r.settings.update(r.profileId, 'request.cookiesPerWorkspace', false);
    await r.send('/set', { workspaceId: two });
    expect(await r.send('/echo', { workspaceId: one })).toBe('sid=abc; theme=dark');
    expect(await listed(one)).toBe(1);
  });

  it('Given a window without an open session, when a request is sent, then the cookie jar is off for it', () => {
    const unused = {} as unknown as CookieJarService;
    const exchange = cookieExchange(unused, {} as unknown as SettingsService, () => undefined);
    expect(exchange({ requestId: 'r', method: 'GET', url: 'x', headers: [] })).toBeUndefined();
  });

  it('Given a cookie that cannot be saved because the session has ended, when the send finishes, then the send is not broken and the failure is logged', () => {
    const failing = {
      forSend: () => [],
      record: () => {
        throw new Error('gone');
      },
    } as unknown as CookieJarService;
    const settings = { get: () => ({ 'request.useCookies': true }) } as unknown as SettingsService;
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const exchange = cookieExchange(
      failing,
      settings,
      () => 'p',
    )({ requestId: 'r', method: 'GET', url: 'x', headers: [] });
    expect(() => {
      exchange?.onChanges([]);
    }).not.toThrow();
    expect(logged).toHaveBeenCalledWith('cookies not saved', expect.any(Error));
    logged.mockRestore();
  });
});

describe('Manage Cookies with a jar that breaks', () => {
  it('Given a failure that is not about the cookie, when a cookie is saved or deleted, then the call fails instead of answering with a problem', async () => {
    const broken = {
      save: () => {
        throw new Error('disk full');
      },
      remove: () => {
        throw new Error('disk full');
      },
    } as unknown as CookieJarService;
    const settings = { get: () => ({}) } as unknown as SettingsService;
    const router = new Router({ isTrustedSender: () => true, onRejected: vi.fn() });
    registerCookieChannels(router, broken, settings, () => 'p');
    const save = { domain: 'a.test', raw: 'a=b' };
    expect(await router.handle('cookies.save', 'app://bundle/', save)).toMatchObject({
      ok: false,
      code: 'HANDLER_FAILED',
    });
    const remove = { domain: 'a.test', name: 'a', path: '/' };
    expect(await router.handle('cookies.delete', 'app://bundle/', remove)).toMatchObject({
      ok: false,
      code: 'HANDLER_FAILED',
    });
  });
});

describe('Manage Cookies', () => {
  it('Given the manager, when a cookie is added, edited by its raw form and deleted, then each call answers and the list follows', async () => {
    const r = await rig();
    const added = await r.call('cookies.save', { domain: 'Example.com', raw: 'token=1; Path=/; Secure' });
    expect(added.value).toMatchObject({ ok: true, cookie: { domain: 'example.com', name: 'token', secure: true } });
    const edited = await r.call('cookies.save', {
      domain: 'example.com',
      raw: 'token=2; Path=/api; HttpOnly',
      previous: { name: 'token', path: '/' },
    });
    expect(edited.value).toMatchObject({
      ok: true,
      cookie: { value: '2', path: '/api', raw: 'token=2; Path=/api; HttpOnly' },
    });
    const listed = (await r.call('cookies.list', {})).value as { domains: { cookies: unknown[] }[] };
    expect(listed.domains).toHaveLength(1);
    expect(listed.domains[0]?.cookies).toHaveLength(1);
    expect(await r.call('cookies.delete', { domain: 'example.com', name: 'token', path: '/api' })).toMatchObject({
      value: { removed: true },
    });
    expect(await r.call('cookies.delete', { domain: 'example.com', name: 'token', path: '/api' })).toMatchObject({
      value: { removed: false },
    });
  });

  it('Given cookies in a domain, when "delete all" is used, then the count that went is returned', async () => {
    const r = await rig();
    await r.call('cookies.save', { domain: 'a.test', raw: 'one=1' });
    await r.call('cookies.save', { domain: 'a.test', raw: 'two=2' });
    expect(await r.call('cookies.deleteDomain', { domain: 'a.test' })).toMatchObject({ value: { removed: 2 } });
    expect(await r.call('cookies.deleteDomain', { domain: 'a.test' })).toMatchObject({ value: { removed: 0 } });
  });

  it('Given text that is not a cookie, when it is saved, then the answer names the problem instead of failing', async () => {
    const r = await rig();
    expect((await r.call('cookies.save', { domain: 'a.test', raw: '=x' })).value).toEqual({
      ok: false,
      problem: 'NO_NAME',
    });
    expect((await r.call('cookies.save', { domain: 'a.test', raw: 'a=b; Domain=b.test' })).value).toEqual({
      ok: false,
      problem: 'DOMAIN_MISMATCH',
    });
    expect((await r.call('cookies.save', { domain: 'a b', raw: 'a=b' })).value).toEqual({
      ok: false,
      problem: 'DOMAIN_INVALID',
    });
    expect(
      (await r.call('cookies.save', { domain: 'a.test', raw: 'a=b; Expires=Wed, 09 Jun 2021 10:18:14 GMT' })).value,
    ).toEqual({ ok: false, problem: 'ALREADY_EXPIRED' });
  });

  it('Given the domain allowlist, when domains are allowed and removed, then scripts may reach exactly the allowed domains', async () => {
    const r = await rig();
    expect((await r.call('cookies.allow', { domain: 'Example.com', allowed: true })).value).toEqual({
      ok: true,
      allowed: ['example.com'],
    });
    expect(r.cookies.scriptsMayAccess(r.profileId, 'api.example.com')).toBe(true);
    expect(r.cookies.scriptsMayAccess(r.profileId, 'other.test')).toBe(false);
    expect(((await r.call('cookies.list', {})).value as { allowed: string[] }).allowed).toEqual(['example.com']);
    expect((await r.call('cookies.allow', { domain: 'example.com', allowed: false })).value).toEqual({
      ok: true,
      allowed: [],
    });
    expect((await r.call('cookies.allow', { domain: 'a b', allowed: true })).value).toEqual({
      ok: false,
      problem: 'DOMAIN_INVALID',
    });
    expect(r.cookies.scriptsMayAccess(r.profileId, 'api.example.com')).toBe(false);
  });
});
