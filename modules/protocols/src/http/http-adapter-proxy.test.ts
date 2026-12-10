import { createServer as createHttp, type Server } from 'node:http';
import { createSecureServer, type ServerHttp2Session } from 'node:http2';
import type { AddressInfo } from 'node:net';
import type { ExecutionEvent, ProxyTarget } from '@api-client/execution';
import { ProxyPolicy, type ProxyPolicyData } from '@api-client/network';
import {
  startCorpusServer,
  startHttpProxy,
  startRawServer,
  startSocksProxy,
  type CorpusServer,
  type TestProxy,
  type TestSocksProxy,
} from '@api-client/testing';
import { generate } from 'selfsigned';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { errorKind } from './error-map.js';
import { HttpAdapter } from '../index.js';
import { context, drain } from './adapter-harness.js';

const through = (proxy: ProxyTarget): HttpAdapter => new HttpAdapter({ proxyFor: () => ({ forUrl: () => proxy }) });

const httpProxy = (port: number, extra: Partial<ProxyTarget> = {}): ProxyTarget => ({
  type: 'http',
  host: '127.0.0.1',
  port,
  ...extra,
});

const socksProxy = (port: number, type: 'socks4' | 'socks5', extra: Partial<ProxyTarget> = {}): ProxyTarget => ({
  type,
  host: '127.0.0.1',
  port,
  ...extra,
});

const bodyOf = (events: ExecutionEvent[]): string =>
  Buffer.concat(events.flatMap((event) => (event.type === 'chunk' ? [Buffer.from(event.bytes)] : []))).toString();

const headOf = (events: ExecutionEvent[]): Extract<ExecutionEvent, { type: 'headers' }> | undefined =>
  events.find((event): event is Extract<ExecutionEvent, { type: 'headers' }> => event.type === 'headers');

/** A port nothing listens on. */
async function closedPort(): Promise<number> {
  const server = createHttp();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => {
    server.close(() => {
      resolve();
    });
  });
  return port;
}

describe('requests through a proxy', () => {
  let origin: CorpusServer;
  let secure: ReturnType<typeof createSecureServer>;
  let secureUrl: string;
  const sessions = new Set<ServerHttp2Session>();
  const open: { close(): Promise<void> }[] = [];
  const track = <T extends { close(): Promise<void> }>(server: T): T => {
    open.push(server);
    return server;
  };

  beforeAll(async () => {
    origin = await startCorpusServer();
    const pems = await generate([{ name: 'commonName', value: 'localhost' }], { keySize: 2048 });
    secure = createSecureServer({ key: pems.private, cert: pems.cert, allowHTTP1: true }, (request, response) => {
      response.end(`secure ${request.httpVersion}`);
    });
    secure.on('session', (session) => sessions.add(session));
    await new Promise<void>((resolve) => secure.listen(0, '127.0.0.1', resolve));
    secureUrl = `https://127.0.0.1:${String((secure.address() as AddressInfo).port)}/`;
  });
  afterAll(async () => {
    await origin.close();
    for (const session of sessions) session.destroy();
    secure.close();
  });
  afterEach(async () => {
    await Promise.all(open.splice(0).map((server) => server.close()));
  });

  describe('an HTTP proxy', () => {
    it('Given a plain http URL, when it runs, then the proxy is asked for the whole address and the answer is the response', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(through(httpProxy(proxy.port)), context(`${origin.baseUrl}/echo?a=1`));
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(headOf(events)?.statusCode).toBe(200);
      expect(proxy.seen).toEqual([`GET ${origin.baseUrl}/echo?a=1`]);
      expect(bodyOf(events)).toContain('"path":"/echo"');
    });

    it('Given a body and headers, when a plain request goes through the proxy, then the proxy forwards the method, the headers and the body', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(
        through(httpProxy(proxy.port)),
        context(`${origin.baseUrl}/echo`, {
          method: 'POST',
          headers: [{ name: 'X-Test', value: 'yes' }],
          body: Buffer.from('payload'),
        }),
      );
      const echoed = JSON.parse(bodyOf(events)) as { method: string; headers: Record<string, string>; body: string };
      expect(echoed).toMatchObject({ method: 'POST', body: 'payload', headers: { 'x-test': 'yes' } });
    });

    it('Given credentials, when a plain request runs, then the proxy gets a Basic Proxy-Authorization header that the origin never sees', async () => {
      const proxy = track(await startHttpProxy({ credentials: 'ann:s3cret' }));
      const events = await drain(
        through(httpProxy(proxy.port, { username: 'ann', password: 's3cret' })),
        context(`${origin.baseUrl}/echo`),
      );
      expect(headOf(events)?.statusCode).toBe(200);
      expect(proxy.authorizations).toEqual([`Basic ${Buffer.from('ann:s3cret').toString('base64')}`]);
      expect(events.map((event) => JSON.stringify(event)).join('')).not.toContain('s3cret');
    });

    it('Given a user name without a password, when a request runs, then the password is empty in the header', async () => {
      const proxy = track(await startHttpProxy({ credentials: 'ann:' }));
      const events = await drain(
        through(httpProxy(proxy.port, { username: 'ann' })),
        context(`${origin.baseUrl}/echo`),
      );
      expect(headOf(events)?.statusCode).toBe(200);
    });

    it('Given a lenient parser, when a plain request goes through the proxy, then it still completes', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(
        through(httpProxy(proxy.port)),
        context(`${origin.baseUrl}/echo`, { http: { strictParser: false } }),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
    });

    it('Given URLs without a port, when they go through a tunnel, then the proxy is asked for the default port of the scheme', async () => {
      const proxy = track(await startHttpProxy({ refuseConnect: 502 }));
      await drain(through(httpProxy(proxy.port)), context('https://127.0.0.1/'));
      await drain(through(httpProxy(proxy.port)), context('http://127.0.0.1/', { http: { httpVersion: 'http2' } }));
      expect(proxy.seen).toEqual(['CONNECT 127.0.0.1:443', 'CONNECT 127.0.0.1:80']);
    });

    it('Given a proxy that asks for credentials the request has none for, when a plain request runs, then its 407 answer is the response', async () => {
      const proxy = track(await startHttpProxy({ credentials: 'ann:s3cret' }));
      const events = await drain(through(httpProxy(proxy.port)), context(`${origin.baseUrl}/echo`));
      expect(headOf(events)?.statusCode).toBe(407);
    });

    it('Given an https URL, when it runs, then a tunnel is opened with CONNECT and the handshake and the request go through it', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(through(httpProxy(proxy.port)), context(secureUrl, { verifyTls: false }));
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.seen).toEqual([`CONNECT 127.0.0.1:${new URL(secureUrl).port}`]);
      expect(headOf(events)).toMatchObject({
        statusCode: 200,
        httpVersion: '2.0',
        network: { tlsProtocol: expect.any(String) as string },
      });
      expect(bodyOf(events)).toBe('secure 2.0');
    });

    it.each([
      ['http1', '1.1'],
      ['http2', '2.0'],
      ['auto', '2.0'],
    ] as const)(
      'Given the HTTP version %s, when an https request goes through the tunnel, then the answer is HTTP %s',
      async (version, expected) => {
        const proxy = track(await startHttpProxy());
        const events = await drain(
          through(httpProxy(proxy.port)),
          context(secureUrl, { verifyTls: false, http: { httpVersion: version } }),
        );
        expect(headOf(events)?.httpVersion).toBe(expected);
      },
    );

    it('Given a certificate that is not trusted, when an https request goes through the tunnel, then the error is the TLS one, not the proxy', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(through(httpProxy(proxy.port)), context(secureUrl));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'tls' });
    });

    it('Given credentials, when an https request runs, then CONNECT carries them', async () => {
      const proxy = track(await startHttpProxy({ credentials: 'ann:s3cret' }));
      const events = await drain(
        through(httpProxy(proxy.port, { username: 'ann', password: 's3cret' })),
        context(secureUrl, { verifyTls: false }),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.authorizations).toEqual([`Basic ${Buffer.from('ann:s3cret').toString('base64')}`]);
    });

    it('Given a plain URL and HTTP/2 prior knowledge, when it runs through the proxy, then it goes through a tunnel too', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(
        through(httpProxy(proxy.port)),
        context(`${origin.baseUrl}/echo`, { http: { httpVersion: 'http2' } }),
      );
      expect(proxy.seen).toEqual([`CONNECT 127.0.0.1:${new URL(origin.baseUrl).port}`]);
      expect(events.at(-1)).toMatchObject({ type: 'error' });
    });

    it('Given a proxy that asks for credentials the request has none for, when an https request runs, then the error says so and is typed proxy', async () => {
      const proxy = track(await startHttpProxy({ credentials: 'ann:s3cret' }));
      const events = await drain(through(httpProxy(proxy.port)), context(secureUrl, { verifyTls: false }));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'proxy', code: 'PROXY_AUTH_REQUIRED' });
    });

    it('Given a proxy that refuses the tunnel, when an https request runs, then the error names the status and is typed proxy', async () => {
      const proxy = track(await startHttpProxy({ refuseConnect: 502 }));
      const events = await drain(through(httpProxy(proxy.port)), context(secureUrl));
      expect(events.at(-1)).toMatchObject({
        type: 'error',
        kind: 'proxy',
        code: 'PROXY_REJECTED',
        message: expect.stringContaining('502') as string,
      });
    });

    it('Given a proxy that closes the connection, when an https request runs, then the error is typed proxy', async () => {
      const proxy = track(await startHttpProxy({ dropConnect: true }));
      const events = await drain(through(httpProxy(proxy.port)), context(secureUrl));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'proxy', code: 'PROXY_REJECTED' });
    });

    it('Given a proxy that cannot be reached, when a plain or an https request runs, then the error names the proxy and is typed proxy', async () => {
      const port = await closedPort();
      for (const url of [`${origin.baseUrl}/echo`, secureUrl]) {
        const events = await drain(through(httpProxy(port)), context(url));
        expect(events.at(-1)).toMatchObject({
          type: 'error',
          kind: 'proxy',
          code: 'PROXY_UNREACHABLE',
          message: expect.stringContaining(`127.0.0.1:${String(port)}`) as string,
        });
      }
    });

    it('Given a proxy that closes a plain request without an answer, when it runs, then the failure is not blamed on the connection to the proxy', async () => {
      const raw = track(await startRawServer((socket) => socket.once('data', () => socket.destroy())));
      const events = await drain(through(httpProxy(raw.port)), context(`${origin.baseUrl}/echo`));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'network' });
    });

    it('Given a proxy that never answers, when the request times out, then the timeout is reported and the pending tunnel is dropped', async () => {
      const proxy = track(await startHttpProxy({ hangConnect: true }));
      const events = await drain(through(httpProxy(proxy.port)), context(secureUrl, { timeoutMs: 150 }));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'timeout' });
      await proxy.close();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    it('Given a request that is cancelled while the proxy opens the tunnel, when the tunnel is ready, then it is dropped', async () => {
      const proxy = track(await startHttpProxy({ delayConnectMs: 200 }));
      const controller = new AbortController();
      setTimeout(() => {
        controller.abort();
      }, 50);
      const events: ExecutionEvent[] = [];
      for await (const event of through(httpProxy(proxy.port)).execute(context(secureUrl), controller.signal)) {
        events.push(event);
      }
      expect(events.at(-1)).toMatchObject({ type: 'cancelled' });
      await new Promise((resolve) => setTimeout(resolve, 300));
    });
  });

  describe('a SOCKS proxy', () => {
    const start = async (options: Parameters<typeof startSocksProxy>[0]): Promise<TestSocksProxy> =>
      track(await startSocksProxy(options));

    it('Given a SOCKS5 proxy, when a plain request runs, then the destination is sent to the proxy and the response comes back', async () => {
      const proxy = await start({ version: 5 });
      const events = await drain(through(socksProxy(proxy.port, 'socks5')), context(`${origin.baseUrl}/echo`));
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.seen).toEqual([`connect 127.0.0.1:${new URL(origin.baseUrl).port}`]);
      expect(bodyOf(events)).toContain('"path":"/echo"');
    });

    it('Given a SOCKS5 proxy with a user name and password, when a request runs, then they are the ones the proxy gets', async () => {
      const proxy = await start({ version: 5, credentials: { username: 'ann', password: 's3cret' } });
      const events = await drain(
        through(socksProxy(proxy.port, 'socks5', { username: 'ann', password: 's3cret' })),
        context(`${origin.baseUrl}/echo`),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.identities).toEqual(['ann:s3cret']);
    });

    it('Given a SOCKS5 proxy that refuses the credentials, when a request runs, then the error is typed proxy', async () => {
      const proxy = await start({ version: 5, credentials: { username: 'ann', password: 's3cret' } });
      const events = await drain(
        through(socksProxy(proxy.port, 'socks5', { username: 'ann', password: 'wrong' })),
        context(`${origin.baseUrl}/echo`),
      );
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'proxy', code: 'PROXY_SOCKS_FAILED' });
    });

    it('Given a SOCKS4 proxy, when a request runs, then the user name is the user id and the response comes back', async () => {
      const proxy = await start({ version: 4 });
      const events = await drain(
        through(socksProxy(proxy.port, 'socks4', { username: 'ann' })),
        context(`${origin.baseUrl}/echo`),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.identities).toEqual(['ann']);
    });

    it('Given a SOCKS proxy and an https URL, when it runs, then the handshake goes through the tunnel', async () => {
      for (const type of ['socks4', 'socks5'] as const) {
        const proxy = await start({ version: type === 'socks4' ? 4 : 5 });
        const events = await drain(through(socksProxy(proxy.port, type)), context(secureUrl, { verifyTls: false }));
        expect(events.at(-1)).toMatchObject({ type: 'completed' });
        expect(bodyOf(events)).toBe('secure 2.0');
      }
    });

    it('Given a SOCKS proxy that refuses the destination, when a request runs, then the error says so and is typed proxy', async () => {
      for (const type of ['socks4', 'socks5'] as const) {
        const proxy = await start({ version: type === 'socks4' ? 4 : 5, refuse: true });
        const events = await drain(through(socksProxy(proxy.port, type)), context(`${origin.baseUrl}/echo`));
        expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'proxy', code: 'PROXY_SOCKS_FAILED' });
      }
    });

    it('Given a SOCKS proxy that cannot be reached, when a request runs, then the error is the unreachable one', async () => {
      const events = await drain(through(socksProxy(await closedPort(), 'socks5')), context(`${origin.baseUrl}/echo`));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'proxy', code: 'PROXY_UNREACHABLE' });
    });
  });

  describe('the policy of the application', () => {
    const adapterOf = (data: ProxyPolicyData): HttpAdapter =>
      new HttpAdapter({ proxyFor: () => new ProxyPolicy(data) });

    it('Given a custom proxy with a bypass list, when a bypassed and another host are requested, then only the other goes through the proxy', async () => {
      const proxy = track(await startHttpProxy());
      const bypassed = `127.0.0.1:${new URL(origin.baseUrl).port}`;
      const adapter = adapterOf({
        custom: { forHttp: true, forHttps: true, bypass: bypassed, server: httpProxy(proxy.port) },
      });
      await drain(adapter, context(`${origin.baseUrl}/echo`));
      expect(proxy.seen).toEqual([]);
      const other = track(await startRawServer('')); // a port that is not bypassed
      await drain(adapter, context(`http://127.0.0.1:${String(other.port)}/`, { timeoutMs: 300 }));
      expect(proxy.seen).toEqual([`GET http://127.0.0.1:${String(other.port)}/`]);
    });

    it('Given a redirect to a bypassed host, when it is followed, then the first hop goes through the proxy and the second does not', async () => {
      const proxy = track(await startHttpProxy());
      const target = new URL(origin.baseUrl);
      const redirecting: Server = createHttp((_request, response) => {
        response.writeHead(302, { location: `http://127.0.0.1:${target.port}/echo` });
        response.end();
      });
      await new Promise<void>((resolve) => redirecting.listen(0, '127.0.0.1', resolve));
      track({
        close: () =>
          new Promise<void>((resolve) => {
            redirecting.close(() => {
              resolve();
            });
          }),
      });
      const from = `http://127.0.0.1:${String((redirecting.address() as AddressInfo).port)}/start`;
      const events = await drain(
        adapterOf({
          custom: { forHttp: true, forHttps: true, bypass: `127.0.0.1:${target.port}`, server: httpProxy(proxy.port) },
        }),
        context(from),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.seen).toEqual([`GET ${from}`]);
      expect(bodyOf(events)).toContain('"path":"/echo"');
    });

    it('Given the proxy variables of the environment, when a request runs, then it goes through the proxy they name', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(
        adapterOf({ environment: { httpProxy: `http://127.0.0.1:${String(proxy.port)}` } }),
        context(`${origin.baseUrl}/echo`),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.seen).toHaveLength(1);
    });

    it('Given the answer of the system for the first URL, when a request runs, then it goes through that proxy', async () => {
      const proxy = track(await startHttpProxy());
      const events = await drain(
        adapterOf({ system: { origin: origin.baseUrl, result: `PROXY 127.0.0.1:${String(proxy.port)}` } }),
        context(`${origin.baseUrl}/echo`),
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
      expect(proxy.seen).toHaveLength(1);
    });

    it('Given no policy, when a request runs, then it connects directly', async () => {
      const proxy: TestProxy = track(await startHttpProxy());
      await drain(new HttpAdapter({ proxyFor: () => undefined }), context(`${origin.baseUrl}/echo`));
      expect(proxy.seen).toEqual([]);
    });
  });

  it('Given the codes of a proxy failure, when the kind is read, then it is proxy', () => {
    expect(errorKind(Object.assign(new Error('x'), { code: 'PROXY_REJECTED' }))).toBe('proxy');
  });
});
