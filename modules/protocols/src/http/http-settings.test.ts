import { createServer as createHttp2, createSecureServer, type Http2Server, type Http2SecureServer } from 'node:http2';
import { createServer as createHttp, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createServer as createHttps, type Server as HttpsServer } from 'node:https';
import { createServer as createTcp, type AddressInfo } from 'node:net';
import type { ExecutionContext, ExecutionEvent, HttpOptions } from '@api-client/execution';
import { MemoryCookieJar } from '@api-client/network';
import { generate } from 'selfsigned';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { HttpAdapter } from '../index.js';

type Handler = (request: IncomingMessage, response: ServerResponse) => void;

interface Echo {
  method: string;
  url: string;
  headers: Record<string, string | string[]>;
  body: string;
}

/** Answers with what it received, or redirects or sets a cookie when the path asks for it. */
const handler: Handler = (request, response) => {
  const url = new URL(String(request.url), 'http://local');
  const chunks: Buffer[] = [];
  request.on('data', (chunk: Buffer) => chunks.push(chunk));
  request.on('end', () => {
    if (url.pathname === '/redirect') {
      response.writeHead(Number(url.searchParams.get('code')), { location: url.searchParams.get('to') ?? '' });
      response.end();
      return;
    }
    if (url.pathname === '/loop') {
      response.writeHead(302, { location: '/loop' });
      response.end();
      return;
    }
    if (url.pathname === '/bad-location') {
      response.writeHead(302, { location: 'http://[' });
      response.end();
      return;
    }
    if (url.pathname === '/no-location') {
      response.writeHead(302);
      response.end('no location');
      return;
    }
    if (url.pathname === '/cookie') response.setHeader('set-cookie', ['sid=abc; Path=/']);
    const echo: Echo = {
      method: String(request.method),
      url: String(request.url),
      headers: request.headers as Record<string, string | string[]>,
      body: Buffer.concat(chunks).toString('utf8'),
    };
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(echo));
  });
};

const listen = async <T extends Server | HttpsServer | Http2Server | Http2SecureServer>(
  server: T,
): Promise<[T, number]> => {
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  return [server, (server.address() as AddressInfo).port];
};

const context = (url: string, extra: Partial<ExecutionContext> = {}): ExecutionContext => ({
  requestId: 'r',
  protocol: 'http',
  method: 'GET',
  url,
  headers: [],
  timeoutMs: 5000,
  ...extra,
});

interface Outcome {
  events: ExecutionEvent[];
  echo: Echo | undefined;
  head: Extract<ExecutionEvent, { type: 'headers' }> | undefined;
  last: ExecutionEvent | undefined;
}

async function run(
  adapter: HttpAdapter,
  ctx: ExecutionContext,
  signal = new AbortController().signal,
): Promise<Outcome> {
  const events: ExecutionEvent[] = [];
  const chunks: Buffer[] = [];
  for await (const event of adapter.execute(ctx, signal)) {
    events.push(event);
    if (event.type === 'chunk') chunks.push(Buffer.from(event.bytes));
  }
  const text = Buffer.concat(chunks).toString('utf8');
  let echo: Echo | undefined;
  try {
    echo = JSON.parse(text) as Echo;
  } catch {
    echo = undefined;
  }
  const head = events.find((event): event is Extract<ExecutionEvent, { type: 'headers' }> => event.type === 'headers');
  return { events, echo, head, last: events.at(-1) };
}

const http = (extra: Partial<HttpOptions>): Partial<ExecutionContext> => ({ http: extra });

describe('redirect settings', () => {
  let first: Server;
  let second: Server;
  let one: string;
  let two: string;
  beforeAll(async () => {
    const [a, portA] = await listen(createHttp(handler));
    const [b, portB] = await listen(createHttp(handler));
    first = a;
    second = b;
    one = `http://127.0.0.1:${String(portA)}`;
    two = `http://127.0.0.1:${String(portB)}`;
  });
  afterAll(() => {
    for (const server of [first, second]) {
      server.closeAllConnections();
      server.close();
    }
  });

  it('Given automatic redirects on, when a 302 answers, then the final response is the one it points to', async () => {
    const out = await run(new HttpAdapter(), context(`${one}/redirect?code=302&to=/echo`));
    expect(out.head?.statusCode).toBe(200);
    expect(out.echo?.url).toBe('/echo');
  });

  it('Given automatic redirects off, when a 302 answers, then the 302 itself is the response', async () => {
    const out = await run(
      new HttpAdapter(),
      context(`${one}/redirect?code=302&to=/echo`, http({ followRedirects: false })),
    );
    expect(out.head?.statusCode).toBe(302);
  });

  it('Given a redirect without a Location or with one that is not a URL, when it answers, then it is the final response', async () => {
    expect((await run(new HttpAdapter(), context(`${one}/no-location`))).head?.statusCode).toBe(302);
    expect((await run(new HttpAdapter(), context(`${one}/bad-location`))).head?.statusCode).toBe(302);
  });

  it('Given a loop, when the maximum number of redirects is reached, then the request fails and says how many were followed', async () => {
    const out = await run(new HttpAdapter(), context(`${one}/loop`, http({ maxRedirects: 3 })));
    expect(out.last).toMatchObject({ type: 'error', kind: 'network', message: 'More than 3 redirects were followed.' });
    const none = await run(new HttpAdapter(), context(`${one}/redirect?code=302&to=/echo`, http({ maxRedirects: 0 })));
    expect(none.last).toMatchObject({ type: 'error', message: 'More than 0 redirects were followed.' });
  });

  it('Given a POST that is redirected with 301, 302 or 303, when it follows, then it becomes a GET without the body and without its content headers', async () => {
    for (const code of [301, 302, 303]) {
      const out = await run(
        new HttpAdapter(),
        context(`${one}/redirect?code=${String(code)}&to=/echo`, {
          method: 'POST',
          headers: [
            { name: 'Content-Type', value: 'text/plain' },
            { name: 'Content-Length', value: '4' },
          ],
          body: new TextEncoder().encode('data'),
        }),
      );
      expect(out.echo).toMatchObject({ method: 'GET', body: '' });
      expect(out.echo?.headers['content-type']).toBeUndefined();
    }
  });

  it('Given "follow original method", when a POST is redirected, then the method and the body stay, also after a 303', async () => {
    for (const code of [302, 303]) {
      const out = await run(
        new HttpAdapter(),
        context(`${one}/redirect?code=${String(code)}&to=/echo`, {
          method: 'POST',
          body: new TextEncoder().encode('data'),
          headers: [{ name: 'Content-Length', value: '4' }],
          ...http({ followOriginalMethod: true }),
        }),
      );
      expect(out.echo).toMatchObject({ method: 'POST', body: 'data' });
    }
  });

  it('Given a 307, when a POST is redirected, then the method and the body stay', async () => {
    const out = await run(
      new HttpAdapter(),
      context(`${one}/redirect?code=307&to=/echo`, {
        method: 'POST',
        body: new TextEncoder().encode('keep'),
        headers: [{ name: 'Content-Length', value: '4' }],
      }),
    );
    expect(out.echo).toMatchObject({ method: 'POST', body: 'keep' });
  });

  it('Given a HEAD or a GET, when it is redirected with 303, then a HEAD stays a HEAD and a GET stays a GET', async () => {
    const head = await run(new HttpAdapter(), context(`${one}/redirect?code=303&to=/echo`, { method: 'HEAD' }));
    expect(head.head?.statusCode).toBe(200);
    const get = await run(new HttpAdapter(), context(`${one}/redirect?code=303&to=/echo`));
    expect(get.echo?.method).toBe('GET');
  });

  it('Given an Authorization header, when a redirect goes to another host, then it is dropped unless "follow Authorization header" is on; on the same host it stays', async () => {
    const authorization = [{ name: 'Authorization', value: 'Bearer t' }];
    const target = `${two}/echo`;
    const dropped = await run(
      new HttpAdapter(),
      context(`${one}/redirect?code=302&to=${encodeURIComponent(target)}`, { headers: authorization }),
    );
    expect(dropped.echo?.headers['authorization']).toBeUndefined();
    const kept = await run(
      new HttpAdapter(),
      context(`${one}/redirect?code=302&to=${encodeURIComponent(target)}`, {
        headers: authorization,
        ...http({ followAuthorization: true }),
      }),
    );
    expect(kept.echo?.headers['authorization']).toBe('Bearer t');
    const same = await run(new HttpAdapter(), context(`${one}/redirect?code=302&to=/echo`, { headers: authorization }));
    expect(same.echo?.headers['authorization']).toBe('Bearer t');
  });

  it('Given a redirect, when it is followed, then the Referer is the previous URL without credentials and fragment, unless it is removed', async () => {
    const credentials = `http://user:pass@${one.slice('http://'.length)}/redirect?code=302&to=/echo#part`;
    const sent = await run(
      new HttpAdapter(),
      context(credentials, { headers: [{ name: 'Referer', value: 'http://old.test/' }] }),
    );
    expect(sent.echo?.headers['referer']).toBe(`${one}/redirect?code=302&to=/echo`);
    const removed = await run(
      new HttpAdapter(),
      context(`${one}/redirect?code=302&to=/echo`, {
        headers: [{ name: 'Referer', value: 'http://old.test/' }],
        ...http({ removeReferer: true }),
      }),
    );
    expect(removed.echo?.headers['referer']).toBeUndefined();
  });

  it('Given a redirect whose body is cut short, when the body is read, then the request fails instead of following it', async () => {
    const broken = createTcp((socket) => {
      socket.once('data', () => {
        socket.write('HTTP/1.1 302 Found\r\nLocation: /x\r\nContent-Length: 10\r\n\r\nabc');
        setTimeout(() => socket.destroy(), 20);
      });
    });
    const [, port] = await listen(broken as unknown as Server);
    const out = await run(new HttpAdapter(), context(`http://127.0.0.1:${String(port)}/`));
    expect(out.last).toMatchObject({ type: 'error' });
    broken.close();
  });

  it('Given a cancel while redirects are followed, when it happens, then the request ends as cancelled', async () => {
    const controller = new AbortController();
    const pending = run(new HttpAdapter(), context(`${one}/loop`, http({ maxRedirects: 100000 })), controller.signal);
    setTimeout(() => {
      controller.abort();
    }, 20);
    expect((await pending).last).toMatchObject({ type: 'cancelled' });
  });
});

describe('cookie jar setting', () => {
  let server: Server;
  let url: string;
  beforeAll(async () => {
    const [created, port] = await listen(createHttp(handler));
    server = created;
    url = `http://127.0.0.1:${String(port)}`;
  });
  afterAll(() => {
    server.closeAllConnections();
    server.close();
  });

  it('Given the cookie jar on, when a response sets a cookie, then the next request to the host sends it', async () => {
    const jar = new MemoryCookieJar();
    const adapter = new HttpAdapter({ jar });
    await run(adapter, context(`${url}/cookie`));
    const out = await run(adapter, context(`${url}/echo`));
    expect(out.echo?.headers['cookie']).toBe('sid=abc');
  });

  it('Given the cookie jar disabled for a request, when it is sent, then stored cookies are not sent and the cookies it receives are not stored', async () => {
    const jar = new MemoryCookieJar();
    const adapter = new HttpAdapter({ jar });
    await run(adapter, context(`${url}/cookie`));
    const off = await run(adapter, context(`${url}/echo`, http({ useCookieJar: false })));
    expect(off.echo?.headers['cookie']).toBeUndefined();
    const other = new MemoryCookieJar();
    await run(new HttpAdapter({ jar: other }), context(`${url}/cookie`, http({ useCookieJar: false })));
    expect(other.cookieHeader(new URL(url))).toBeUndefined();
  });

  it('Given a jar chosen for each request, when one request has a jar and another none, then only the first one sends and stores cookies', async () => {
    const own = new MemoryCookieJar();
    const adapter = new HttpAdapter({ jarFor: (request) => (request.requestId === 'with-jar' ? own : undefined) });
    await run(adapter, context(`${url}/cookie`, { requestId: 'with-jar' }));
    expect((await run(adapter, context(`${url}/echo`, { requestId: 'with-jar' }))).echo?.headers['cookie']).toBe(
      'sid=abc',
    );
    expect((await run(adapter, context(`${url}/echo`, { requestId: 'other' }))).echo?.headers['cookie']).toBe(
      undefined,
    );
  });

  it('Given a Cookie header written by the user, when the jar has cookies, then the user header wins and is sent alone', async () => {
    const jar = new MemoryCookieJar();
    const adapter = new HttpAdapter({ jar });
    await run(adapter, context(`${url}/cookie`));
    const out = await run(adapter, context(`${url}/echo`, { headers: [{ name: 'Cookie', value: 'mine=1' }] }));
    expect(out.echo?.headers['cookie']).toBe('mine=1');
  });

  it('Given no cookie jar at all, when a response sets a cookie, then nothing is sent afterwards', async () => {
    const adapter = new HttpAdapter();
    await run(adapter, context(`${url}/cookie`));
    expect((await run(adapter, context(`${url}/echo`))).echo?.headers['cookie']).toBeUndefined();
  });

  it('Given a cookie set on a redirect, when the redirect is followed, then the cookie is sent to its target', async () => {
    const jar = new MemoryCookieJar();
    const out = await run(new HttpAdapter({ jar }), context(`${url}/redirect?code=302&to=/cookie`));
    expect(out.head?.statusCode).toBe(200);
    expect(jar.cookieHeader(new URL(url))).toBe('sid=abc');
  });
});

describe('strict parser and timeout', () => {
  it('Given a response with an invalid header, when the strict parser is on it fails and when it is off the response is read', async () => {
    const server = createTcp((socket) => {
      socket.once('data', () => {
        socket.end('HTTP/1.1 200 OK\r\nX-A: a\x01b\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok');
      });
    });
    const [, port] = await listen(server as unknown as Server);
    const url = `http://127.0.0.1:${String(port)}/`;
    const strict = await run(new HttpAdapter(), context(url));
    expect(strict.last).toMatchObject({ type: 'error', kind: 'network' });
    const lenient = await run(new HttpAdapter(), context(url, http({ strictParser: false })));
    expect(lenient.last).toMatchObject({ type: 'completed' });
    server.close();
  });

  it('Given a timeout, when the server does not answer in time, then the request fails with a timeout; 0 waits without limit', async () => {
    const slow = createHttp((_request, response) => {
      setTimeout(() => response.end('late'), 300);
    });
    const [, port] = await listen(slow);
    const url = `http://127.0.0.1:${String(port)}/`;
    expect((await run(new HttpAdapter(), context(url, { timeoutMs: 50 }))).last).toMatchObject({
      type: 'error',
      kind: 'timeout',
    });
    expect((await run(new HttpAdapter(), context(url, { timeoutMs: 0 }))).last).toMatchObject({ type: 'completed' });
    slow.closeAllConnections();
    slow.close();
  });

  it('Given a header that cannot be sent, when the request starts, then it fails with the reason instead of throwing', async () => {
    const out = await run(
      new HttpAdapter(),
      context('http://127.0.0.1:9/', { headers: [{ name: 'Bad Name', value: 'x' }] }),
    );
    expect(out.last).toMatchObject({ type: 'error' });
  });

  it('Given a cancel before the request starts, when it runs, then it is cancelled and nothing is sent', async () => {
    const controller = new AbortController();
    controller.abort();
    expect((await run(new HttpAdapter(), context('http://127.0.0.1:9/'), controller.signal)).last).toMatchObject({
      type: 'cancelled',
    });
  });
});

describe('HTTP version and TLS handshake', () => {
  let secure: Http2SecureServer;
  let clear: Http2Server;
  let plain: Server;
  let tls13: HttpsServer;
  let tls12: HttpsServer;
  let secureUrl: string;
  let clearUrl: string;
  let plainUrl: string;
  let tls13Url: string;
  let tls12Url: string;
  let tls12Connections = 0;
  beforeAll(async () => {
    const pems = await generate([{ name: 'commonName', value: 'localhost' }], { keySize: 2048 });
    const credentials = { key: pems.private, cert: pems.cert };
    const [s, secureP] = await listen(createSecureServer({ ...credentials, allowHTTP1: true }, handler as never));
    const [c, clearP] = await listen(createHttp2(handler as never));
    const [p, plainP] = await listen(createHttp(handler));
    const [t13, p13] = await listen(createHttps({ ...credentials, minVersion: 'TLSv1.3' }, handler));
    const [t12, p12] = await listen(
      createHttps({ ...credentials, maxVersion: 'TLSv1.2', ciphers: 'ECDHE-RSA-AES128-GCM-SHA256' }, handler),
    );
    t12.on('secureConnection', () => {
      tls12Connections += 1;
    });
    [secure, clear, plain, tls13, tls12] = [s, c, p, t13, t12];
    [secureUrl, clearUrl, plainUrl, tls13Url, tls12Url] = [
      `https://127.0.0.1:${String(secureP)}`,
      `http://127.0.0.1:${String(clearP)}`,
      `http://127.0.0.1:${String(plainP)}`,
      `https://127.0.0.1:${String(p13)}`,
      `https://127.0.0.1:${String(p12)}`,
    ];
  });
  afterAll(() => {
    secure.close();
    clear.close();
    plain.closeAllConnections();
    plain.close();
    tls13.closeAllConnections();
    tls13.close();
    tls12.closeAllConnections();
    tls12.close();
  });

  const request = (
    url: string,
    extra: Partial<HttpOptions> = {},
    more: Partial<ExecutionContext> = {},
  ): Promise<Outcome> => run(new HttpAdapter(), context(url, { verifyTls: false, ...more, ...http(extra) }));

  it('Given a server that speaks both, when the version is auto, then HTTP/2 is negotiated and the body and the headers arrive', async () => {
    const out = await request(
      `${secureUrl}/echo?x=1`,
      {},
      {
        headers: [
          { name: 'X-Dup', value: 'a' },
          { name: 'X-Dup', value: 'b' },
          { name: 'Host', value: 'example.test' },
          { name: 'Connection', value: 'close' },
        ],
      },
    );
    expect(out.head?.httpVersion).toBe('2.0');
    expect(out.echo).toMatchObject({ method: 'GET', url: '/echo?x=1' });
    expect(out.echo?.headers['x-dup']).toBe('a, b');
    expect(out.echo?.headers[':authority']).toBe('example.test');
    expect(out.head?.network).toMatchObject({ tlsProtocol: expect.stringMatching(/^TLSv1\.[23]$/) as string });
  });

  it('Given HTTP/1.x forced, when the server speaks both, then HTTP/1.1 is used', async () => {
    expect((await request(`${secureUrl}/echo`, { httpVersion: 'http1' })).head?.httpVersion).toBe('1.1');
  });

  it('Given HTTP/2 forced, when the server speaks it, then HTTP/2 is used, also with a body and without TLS', async () => {
    const withBody = await request(
      `${secureUrl}/echo`,
      { httpVersion: 'http2' },
      { method: 'POST', body: new TextEncoder().encode('payload'), headers: [{ name: 'Content-Length', value: '7' }] },
    );
    expect(withBody.head?.httpVersion).toBe('2.0');
    expect(withBody.echo).toMatchObject({ method: 'POST', body: 'payload' });
    const cleartext = await request(`${clearUrl}/echo`, { httpVersion: 'http2' });
    expect(cleartext.head?.httpVersion).toBe('2.0');
  });

  it('Given auto over plain http, when the server is HTTP/1, then HTTP/1.1 is used', async () => {
    expect((await request(`${plainUrl}/echo`)).head?.httpVersion).toBe('1.1');
  });

  it('Given HTTP/2 forced, when the server does not speak it, then the request fails', async () => {
    expect((await request(`${plainUrl}/echo`, { httpVersion: 'http2' })).last).toMatchObject({ type: 'error' });
    expect((await request(`${tls13Url}/echo`, { httpVersion: 'http2' })).last).toMatchObject({ type: 'error' });
  });

  it('Given a cancel during an HTTP/2 request, when it happens, then the request is cancelled', async () => {
    const controller = new AbortController();
    const pending = run(
      new HttpAdapter(),
      context(`${secureUrl}/echo`, { verifyTls: false, ...http({ httpVersion: 'http2' }) }),
      controller.signal,
    );
    controller.abort();
    expect((await pending).last).toMatchObject({ type: 'cancelled' });
  });

  it('Given a certificate that is not trusted, when the version is auto, then the handshake error is typed tls', async () => {
    const out = await run(new HttpAdapter(), context(`${secureUrl}/echo`));
    expect(out.last).toMatchObject({ type: 'error', kind: 'tls' });
  });

  it('Given a server that only speaks TLS 1.3, when TLS 1.3 is disabled, then the handshake fails; when it is not, then it completes with TLS 1.3', async () => {
    const ok = await request(`${tls13Url}/echo`);
    expect(ok.head?.network?.tlsProtocol).toBe('TLSv1.3');
    const off = await request(`${tls13Url}/echo`, { disabledTlsProtocols: ['TLSv1.3'] });
    expect(off.last).toMatchObject({ type: 'error', kind: 'tls' });
  });

  it('Given a server that only speaks TLS 1.2, when TLS 1.2 is disabled, then the handshake fails', async () => {
    expect((await request(`${tls12Url}/echo`)).head?.network?.tlsProtocol).toBe('TLSv1.2');
    expect((await request(`${tls12Url}/echo`, { disabledTlsProtocols: ['TLSv1.2'] })).last).toMatchObject({
      type: 'error',
      kind: 'tls',
    });
  });

  it('Given a list of cipher suites, when the server accepts one of them it is used, and when it accepts none the handshake fails', async () => {
    const accepted = await request(`${tls12Url}/echo`, {
      cipherSuites: ['ECDHE-RSA-AES256-GCM-SHA384', 'ECDHE-RSA-AES128-GCM-SHA256'],
    });
    expect(accepted.head?.network?.cipher).toBe('ECDHE-RSA-AES128-GCM-SHA256');
    const refused = await request(`${tls12Url}/echo`, { cipherSuites: ['ECDHE-RSA-AES256-GCM-SHA384'] });
    expect(refused.last).toMatchObject({ type: 'error', kind: 'tls' });
  });

  it('Given auto over TLS with a server that speaks HTTP/1.1 only, when the request runs, then the negotiated connection is the only one that is opened', async () => {
    const before = tls12Connections;
    await request(`${tls12Url}/echo`);
    expect(tls12Connections - before).toBe(1);
  });

  it('Given a host name and no port, when the version is auto, then the name is sent for certificate checks and 443 is the default port', async () => {
    const named = await request(`${tls12Url.replace('127.0.0.1', 'localhost')}/echo`);
    expect(named.last).toMatchObject({ type: 'completed' });
    expect((await request('https://127.0.0.1/echo')).last).toMatchObject({ type: 'error' });
  });

  it('Given the server cipher order preference, when it is on, then the request still completes', async () => {
    expect((await request(`${tls12Url}/echo`, { serverCipherOrder: true })).last).toMatchObject({ type: 'completed' });
  });
});
