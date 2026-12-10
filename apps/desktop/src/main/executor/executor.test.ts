import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ExecutionEvent } from '@api-client/execution';
import type { CookieChange, StoredCookie } from '@api-client/network';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExecutorClient, type Child } from './client.js';
import type { FromExecutor, MessagePort, ToExecutor } from './messages.js';
import { startWorker } from './worker.js';

class FakeChild implements Child {
  public readonly sent: ToExecutor[] = [];
  public killed = false;
  private readonly listeners = new Map<string, (message?: unknown) => void>();

  public postMessage(message: unknown): void {
    this.sent.push(message as ToExecutor);
  }

  public on(event: 'message' | 'exit', listener: (message?: never) => void): void {
    this.listeners.set(event, listener as (message?: unknown) => void);
  }

  public kill(): boolean {
    this.killed = true;
    return true;
  }

  public say(message: FromExecutor): void {
    this.listeners.get('message')?.(message);
  }

  public exit(): void {
    this.listeners.get('exit')?.();
  }
}

const input = (requestId: string): { requestId: string; method: string; url: string } => ({
  requestId,
  method: 'GET',
  url: 'http://x/',
});

describe('ExecutorClient', () => {
  it('Given no request yet, when the first one is sent, then the process starts once and events and the result are routed by request id', async () => {
    const children: FakeChild[] = [];
    const client = new ExecutorClient(() => {
      const child = new FakeChild();
      children.push(child);
      return child;
    });
    const events: ExecutionEvent[] = [];
    const first = client.send(input('a'), (event) => events.push(event));
    const second = client.send(input('b'), () => undefined);
    expect(children).toHaveLength(1);
    expect(children[0]?.sent).toEqual([
      { type: 'send', input: input('a') },
      { type: 'send', input: input('b') },
    ]);
    children[0]?.say({ type: 'event', requestId: 'a', event: { type: 'cancelled' } });
    children[0]?.say({ type: 'event', requestId: 'unknown', event: { type: 'cancelled' } });
    children[0]?.say({ type: 'result', result: { requestId: 'b', outcome: 'cancelled' } });
    children[0]?.say({ type: 'result', result: { requestId: 'a', outcome: 'cancelled' } });
    children[0]?.say({ type: 'result', result: { requestId: 'a', outcome: 'cancelled' } });
    expect(events).toEqual([{ type: 'cancelled' }]);
    expect(await first).toEqual({ requestId: 'a', outcome: 'cancelled' });
    expect(await second).toEqual({ requestId: 'b', outcome: 'cancelled' });
  });

  it('Given a request in flight, when it is cancelled, then the process is told; an unknown or finished request is not', async () => {
    const child = new FakeChild();
    const client = new ExecutorClient(() => child);
    const running = client.send(input('a'), () => undefined);
    expect(client.cancel('a')).toBe(true);
    expect(client.cancel('b')).toBe(false);
    expect(child.sent.at(-1)).toEqual({ type: 'cancel', requestId: 'a' });
    child.say({ type: 'result', result: { requestId: 'a', outcome: 'cancelled' } });
    await running;
    expect(client.cancel('a')).toBe(false);
  });

  it('Given the process dies with requests in flight, when it exits, then each fails with a typed error and the next request starts a new process', async () => {
    const children: FakeChild[] = [];
    const client = new ExecutorClient(() => {
      const child = new FakeChild();
      children.push(child);
      return child;
    });
    const events: ExecutionEvent[] = [];
    const running = client.send(input('a'), (event) => events.push(event));
    children[0]?.exit();
    expect(await running).toMatchObject({ outcome: 'failed', error: { kind: 'network' } });
    expect(events).toEqual([expect.objectContaining({ type: 'error', kind: 'network' })]);
    void client.send(input('b'), () => undefined);
    expect(children).toHaveLength(2);
  });

  it('Given an old process that exits after a new one started, when it exits, then the new process stays', () => {
    const children: FakeChild[] = [];
    const client = new ExecutorClient(() => {
      const child = new FakeChild();
      children.push(child);
      return child;
    });
    void client.send(input('a'), () => undefined);
    client.stop();
    void client.send(input('b'), () => undefined);
    children[0]?.exit();
    void client.send(input('c'), () => undefined);
    expect(children).toHaveLength(2);
  });

  it('Given a running process, when it is stopped, then it is killed; stopping without a process is harmless', () => {
    const child = new FakeChild();
    const client = new ExecutorClient(() => child);
    client.stop();
    void client.send(input('a'), () => undefined);
    client.stop();
    expect(child.killed).toBe(true);
  });
});

function port(): { port: MessagePort; deliver: (message: ToExecutor) => void; posted: FromExecutor[] } {
  let listener: (message: { data: unknown }) => void = () => undefined;
  const posted: FromExecutor[] = [];
  return {
    port: {
      postMessage: (message) => posted.push(message as FromExecutor),
      on: (_event, next) => {
        listener = next;
      },
    },
    deliver: (message) => {
      listener({ data: message });
    },
    posted,
  };
}

const COOKIE: StoredCookie = {
  name: 'sid',
  value: 'abc',
  domain: '127.0.0.1',
  path: '/',
  expires: 'Session',
  httpOnly: false,
  secure: false,
  sameSite: '',
  hostOnly: true,
};

describe('ExecutorClient cookies', () => {
  it('Given a send with a cookie jar, when the process reports the changes, then the cookies go out with the request and the changes come back to its caller', async () => {
    const child = new FakeChild();
    const client = new ExecutorClient(() => child);
    const seen: (readonly CookieChange[])[] = [];
    const running = client.send(input('a'), () => undefined, {
      cookies: [COOKIE],
      onChanges: (changes) => seen.push(changes),
    });
    void client.send(input('b'), () => undefined);
    expect(child.sent).toEqual([
      { type: 'send', input: input('a'), cookies: [COOKIE] },
      { type: 'send', input: input('b') },
    ]);
    const put: CookieChange = { type: 'put', cookie: COOKIE };
    child.say({ type: 'cookies', requestId: 'a', changes: [put] });
    child.say({ type: 'cookies', requestId: 'b', changes: [put] });
    child.say({ type: 'cookies', requestId: 'unknown', changes: [put] });
    child.say({ type: 'result', result: { requestId: 'a', outcome: 'cancelled' } });
    await running;
    expect(seen).toEqual([[put]]);
  });
});

describe('executor worker cookies', () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.close();
    server = undefined;
  });

  async function cookieServer(): Promise<string> {
    server = createServer((request, response) => {
      if (request.url === '/set') response.setHeader('set-cookie', 'sid=abc; Path=/');
      response.end(request.headers.cookie ?? '');
    });
    const listening = server;
    await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${String((listening.address() as AddressInfo).port)}`;
  }

  const body = (posted: readonly FromExecutor[], requestId: string): string => {
    const done = posted.find((message) => message.type === 'result' && message.result.requestId === requestId);
    const file = done?.type === 'result' ? (done.result.response?.bodyFile ?? '') : '';
    return readFileSync(file, 'utf8');
  };

  it('Given a send with cookies, when the server sets one and the request ends, then the stored cookie is sent and the change is posted before the result', async () => {
    const url = await cookieServer();
    const { port: parent, deliver, posted } = port();
    startWorker(parent, mkdtempSync(join(tmpdir(), 'apic-worker-')));
    deliver({
      type: 'send',
      cookies: [COOKIE],
      input: { requestId: 'r1', method: 'GET', url: `${url}/set`, headers: [] },
    });
    await vi.waitFor(() => {
      expect(posted.at(-1)?.type).toBe('result');
    });
    expect(body(posted, 'r1')).toBe('sid=abc');
    const kinds = posted.map((message) => message.type).filter((type) => type !== 'event');
    expect(kinds).toEqual(['cookies', 'result']);
    expect(posted.find((message) => message.type === 'cookies')).toMatchObject({
      requestId: 'r1',
      changes: [{ type: 'put', cookie: { name: 'sid', value: 'abc', hostOnly: true } }],
    });
  });

  it('Given a send without cookies, when the server sets one, then nothing is sent, stored or posted', async () => {
    const url = await cookieServer();
    const { port: parent, deliver, posted } = port();
    startWorker(parent, mkdtempSync(join(tmpdir(), 'apic-worker-')));
    deliver({ type: 'send', input: { requestId: 'r1', method: 'GET', url: `${url}/set`, headers: [] } });
    await vi.waitFor(() => {
      expect(posted.at(-1)?.type).toBe('result');
    });
    deliver({ type: 'send', input: { requestId: 'r2', method: 'GET', url: `${url}/echo`, headers: [] } });
    await vi.waitFor(() => {
      expect(posted.at(-1)).toMatchObject({ type: 'result', result: { requestId: 'r2' } });
    });
    expect(body(posted, 'r2')).toBe('');
    expect(posted.some((message) => message.type === 'cookies')).toBe(false);
  });
});

describe('executor worker', () => {
  let server: Server | undefined;
  afterEach(() => {
    server?.close();
    server = undefined;
  });

  async function slowServer(): Promise<string> {
    server = createServer((request, response) => {
      response.setHeader('content-type', 'text/plain');
      if (request.url === '/slow') setTimeout(() => response.end('late'), 3000);
      else response.end('hello');
    });
    const listening = server;
    await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve));
    return `http://127.0.0.1:${String((listening.address() as AddressInfo).port)}`;
  }

  it('Given a send message, when the request completes, then events and the result are posted and the body is in the body folder', async () => {
    const url = await slowServer();
    const directory = mkdtempSync(join(tmpdir(), 'apic-worker-'));
    const { port: parent, deliver, posted } = port();
    startWorker(parent, directory);
    deliver({ type: 'send', input: { requestId: 'r1', method: 'GET', url: `${url}/`, headers: [] } });
    await vi.waitFor(() => {
      expect(posted.at(-1)?.type).toBe('result');
    });
    const result = posted.at(-1);
    expect(result).toMatchObject({ type: 'result', result: { outcome: 'completed', response: { statusCode: 200 } } });
    const file = result?.type === 'result' ? (result.result.response?.bodyFile ?? '') : '';
    expect(readFileSync(file, 'utf8')).toBe('hello');
    expect(posted.filter((message) => message.type === 'event').length).toBeGreaterThan(1);
  });

  it('Given a send with Bearer authorization, then the server receives the header, and a configuration that cannot be sent fails as invalid', async () => {
    server = createServer((request, response) => {
      response.end(String(request.headers.authorization));
    });
    const listening = server;
    await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${String((listening.address() as AddressInfo).port)}/`;
    const { port: parent, deliver, posted } = port();
    startWorker(parent, mkdtempSync(join(tmpdir(), 'apic-worker-')));
    const base = { method: 'GET', url, headers: [] };
    deliver({
      type: 'send',
      input: { ...base, requestId: 'ok', auth: { type: 'bearer', fields: { token: 'tok-9' } } },
    });
    await vi.waitFor(() => {
      expect(posted.some((m) => m.type === 'result' && m.result.requestId === 'ok')).toBe(true);
    });
    const done = posted.find((m) => m.type === 'result' && m.result.requestId === 'ok');
    const file = done?.type === 'result' ? (done.result.response?.bodyFile ?? '') : '';
    expect(readFileSync(file, 'utf8')).toBe('Bearer tok-9');
    deliver({ type: 'send', input: { ...base, requestId: 'bad', auth: { type: 'bearer', fields: { nope: 'x' } } } });
    await vi.waitFor(() => {
      expect(posted.some((m) => m.type === 'result' && m.result.requestId === 'bad')).toBe(true);
    });
    const failed = posted.find((m) => m.type === 'result' && m.result.requestId === 'bad');
    expect(failed).toMatchObject({ result: { outcome: 'failed', error: { kind: 'invalid' } } });
  });

  /** A worker and a local server that echoes what it got; `sent` sends one request with an authorization. */
  async function authRig(echo: (request: IncomingMessage) => object): Promise<{
    readonly deliver: ReturnType<typeof port>['deliver'];
    readonly posted: ReturnType<typeof port>['posted'];
    readonly url: string;
    readonly sent: (
      requestId: string,
      auth: { type: string; fields: Record<string, string> },
    ) => Promise<Record<string, string | undefined>>;
  }> {
    server = createServer((request, response) => {
      response.end(JSON.stringify(echo(request)));
    });
    const listening = server;
    await new Promise<void>((resolve) => listening.listen(0, '127.0.0.1', resolve));
    const url = `http://127.0.0.1:${String((listening.address() as AddressInfo).port)}/p`;
    const { port: parent, deliver, posted } = port();
    startWorker(parent, mkdtempSync(join(tmpdir(), 'apic-worker-')));
    const sent = async (
      requestId: string,
      auth: { type: string; fields: Record<string, string> },
    ): Promise<Record<string, string | undefined>> => {
      deliver({ type: 'send', input: { requestId, method: 'GET', url, headers: [], auth } });
      await vi.waitFor(() => {
        expect(posted.some((m) => m.type === 'result' && m.result.requestId === requestId)).toBe(true);
      });
      const done = posted.find((m) => m.type === 'result' && m.result.requestId === requestId);
      const file = done?.type === 'result' ? (done.result.response?.bodyFile ?? '') : '';
      return JSON.parse(readFileSync(file, 'utf8')) as Record<string, string | undefined>;
    };
    return { deliver, posted, url, sent };
  }

  it('Given Basic and API Key authorization, then the server receives the Basic header, the key header, and the key in the query', async () => {
    const { sent } = await authRig((request) => ({
      basic: request.headers.authorization,
      key: request.headers['x-key'],
      url: request.url,
    }));
    expect(await sent('basic', { type: 'basic', fields: { username: 'user', password: 'pass' } })).toMatchObject({
      basic: 'Basic dXNlcjpwYXNz',
    });
    expect(await sent('header', { type: 'apikey', fields: { key: 'X-Key', value: 'k1', in: 'header' } })).toMatchObject(
      { key: 'k1', url: '/p' },
    );
    expect(await sent('query', { type: 'apikey', fields: { key: 'key', value: 'k2', in: 'query' } })).toMatchObject({
      url: '/p?key=k2',
    });
  });

  it('Given JWT Bearer and ASAP authorization, then the server receives a signed token in the header or the query', async () => {
    const { sent } = await authRig((request) => ({
      authorization: request.headers.authorization,
      url: request.url,
    }));
    const claims = (token: string | undefined): Record<string, unknown> =>
      JSON.parse(Buffer.from((token ?? '').split('.')[1] ?? '', 'base64url').toString()) as Record<string, unknown>;
    const header = await sent('jwt-header', { type: 'jwt', fields: { secret: 's', payload: '{"user":"ann"}' } });
    expect(claims(header['authorization']?.replace('Bearer ', ''))).toEqual({ user: 'ann' });
    const query = await sent('jwt-query', {
      type: 'jwt',
      fields: { secret: 's', payload: '{"user":"bob"}', addTokenTo: 'queryParam', queryParamKey: 'jwt' },
    });
    expect(query['authorization']).toBeUndefined();
    expect(claims(new URL(query['url'] ?? '', 'http://x').searchParams.get('jwt') ?? '')).toEqual({ user: 'bob' });
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const asap = await sent('asap', {
      type: 'asap',
      fields: {
        iss: 'issuer',
        aud: 'audience',
        kid: 'issuer/1',
        privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
      },
    });
    expect(claims(asap['authorization']?.replace('Bearer ', ''))).toMatchObject({ iss: 'issuer', aud: 'audience' });
  });

  it('Given a request in flight, when a cancel message arrives, then the result is cancelled', async () => {
    const url = await slowServer();
    const { port: parent, deliver, posted } = port();
    startWorker(parent, mkdtempSync(join(tmpdir(), 'apic-worker-')));
    deliver({ type: 'send', input: { requestId: 'r1', method: 'GET', url: `${url}/slow`, headers: [] } });
    await vi.waitFor(() => {
      expect(posted.some((message) => message.type === 'event')).toBe(true);
    });
    deliver({ type: 'cancel', requestId: 'r1' });
    await vi.waitFor(() => {
      expect(posted.at(-1)).toEqual({ type: 'result', result: { requestId: 'r1', outcome: 'cancelled' } });
    });
  });
});

describe('executor entry', () => {
  it('Given the parent port and the body folder variable, when the entry is loaded, then the worker starts on that port', async () => {
    const received: string[] = [];
    const parentPort: MessagePort = {
      postMessage: () => undefined,
      on: (event) => {
        received.push(event);
      },
    };
    Object.defineProperty(process, 'parentPort', { value: parentPort, configurable: true });
    process.env['EXECUTOR_BODY_DIR'] = mkdtempSync(join(tmpdir(), 'apic-entry-'));
    await import('./entry.js');
    expect(received).toEqual(['message']);
  });
});
