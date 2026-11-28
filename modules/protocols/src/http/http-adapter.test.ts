import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { defineProtocolContract } from '@api-client/execution/contract';
import { type ExecutionContext, type ExecutionEvent } from '@api-client/execution';
import { newHttpRequest, resolveHeaders, withHeaders, type Param } from '@api-client/requests';
import { runCase, startCorpusServer } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { errorKind, errorMessage } from './error-map.js';
import { EventQueue } from './event-queue.js';
import { HttpAdapter } from '../index.js';

defineProtocolContract('HttpAdapter', () => new HttpAdapter());

async function drain(iterable: AsyncIterable<ExecutionEvent>): Promise<ExecutionEvent[]> {
  const events: ExecutionEvent[] = [];
  for await (const event of iterable) events.push(event);
  return events;
}

/** A raw TCP server that keeps the bytes of the first request it receives and answers with an empty 200. */
async function captureServer(): Promise<{ url: string; head: Promise<string>; close: () => void }> {
  let resolveHead: (text: string) => void = () => undefined;
  const head = new Promise<string>((resolve) => {
    resolveHead = resolve;
  });
  const server = createServer((socket) => {
    socket.once('data', (data: Buffer) => {
      resolveHead(data.toString('latin1'));
      socket.end('HTTP/1.1 200 OK\r\ncontent-length: 0\r\nconnection: close\r\n\r\n');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${String(port)}`, head, close: () => server.close() };
}

const base: ExecutionContext = { requestId: 'r', protocol: 'http', method: 'GET', url: '', headers: [], timeoutMs: 0 };

describe('HttpAdapter request bytes', () => {
  it('Given the same request, when sent by the adapter and by postman-runtime, then the request line and the explicit headers are identical', async () => {
    const ours = await captureServer();
    await drain(
      new HttpAdapter().execute(
        { ...base, url: `${ours.url}/path/x?a=1&b=2`, headers: [{ name: 'X-Custom', value: 'one' }] },
        new AbortController().signal,
      ),
    );
    const theirs = await captureServer();
    await runCase({
      id: 'compat',
      group: 'compat',
      collection: {
        info: { name: 'c', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
        item: [
          {
            name: 'c',
            request: {
              method: 'GET',
              header: [{ key: 'X-Custom', value: 'one' }],
              url: `${theirs.url}/path/x?a=1&b=2`,
            },
          },
        ],
      },
    });
    const [oursHead, theirsHead] = [await ours.head, await theirs.head];
    ours.close();
    theirs.close();
    const lines = (text: string): string[] => text.split('\r\n');
    expect(lines(oursHead)[0]).toBe('GET /path/x?a=1&b=2 HTTP/1.1');
    expect(lines(oursHead)[0]).toBe(lines(theirsHead)[0]);
    expect(lines(oursHead)).toContain('X-Custom: one');
    expect(lines(theirsHead)).toContain('X-Custom: one');
  });

  it('Given repeated header names, when sent, then each is sent as its own line in order', async () => {
    const server = await captureServer();
    await drain(
      new HttpAdapter().execute(
        {
          ...base,
          url: `${server.url}/`,
          headers: [
            { name: 'X-Same', value: 'a' },
            { name: 'X-Same', value: 'b' },
          ],
        },
        new AbortController().signal,
      ),
    );
    const head = await server.head;
    server.close();
    const lines = head.split('\r\n');
    expect(lines.indexOf('X-Same: a')).toBeGreaterThan(0);
    expect(lines.indexOf('X-Same: b')).toBeGreaterThan(lines.indexOf('X-Same: a'));
  });

  it('Given a Host header set by the user, when sent, then it is sent as given and not added twice', async () => {
    const server = await captureServer();
    await drain(
      new HttpAdapter().execute(
        { ...base, url: `${server.url}/`, headers: [{ name: 'host', value: 'example.test' }] },
        new AbortController().signal,
      ),
    );
    const head = await server.head;
    server.close();
    expect(head.split('\r\n').filter((line) => line.toLowerCase().startsWith('host:'))).toEqual(['host: example.test']);
  });

  it('Given a body, when it is sent with the resolved headers, then Content-Length and Content-Type are computed from the body unless the user overrides them', async () => {
    const corpus = await startCorpusServer();
    const body = new TextEncoder().encode('{"hello":"wörld"}');
    const send = async (user: Param[]): Promise<{ headers: Record<string, string>; body: string }> => {
      const request = withHeaders(newHttpRequest(), user);
      const { sent } = resolveHeaders(request, {
        url: `${corpus.baseUrl}/echo`,
        token: 't',
        body: { contentType: 'application/json', length: body.length },
      });
      const chunks: Buffer[] = [];
      for await (const event of new HttpAdapter().execute(
        { ...base, method: 'POST', url: `${corpus.baseUrl}/echo`, headers: sent, body },
        new AbortController().signal,
      )) {
        if (event.type === 'chunk') chunks.push(Buffer.from(event.bytes));
      }
      return JSON.parse(Buffer.concat(chunks).toString('utf8')) as { headers: Record<string, string>; body: string };
    };
    const computed = await send([]);
    expect(computed.headers['content-type']).toBe('application/json');
    expect(computed.headers['content-length']).toBe(String(body.length));
    expect(computed.body).toBe('{"hello":"wörld"}');
    const overridden = await send([{ enabled: true, key: 'content-type', value: 'text/plain', description: '' }]);
    expect(overridden.headers['content-type']).toBe('text/plain');
    expect(overridden.headers['content-length']).toBe(String(body.length));
    await corpus.close();
  });

  it('Given a slow consumer of a large body, when it reads, then the socket is paused and resumed and every byte arrives', async () => {
    const corpus = await startCorpusServer();
    let bytes = 0;
    for await (const event of new HttpAdapter().execute(
      { ...base, url: `${corpus.baseUrl}/stream?mb=4` },
      new AbortController().signal,
    )) {
      if (event.type !== 'chunk') continue;
      bytes += event.bytes.length;
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    await corpus.close();
    expect(bytes).toBe(4 * 1024 * 1024);
  });

  it('Given a server that drops the connection in the middle of the body, when it runs, then the error is typed network', async () => {
    const server = createServer((socket) => {
      socket.once('data', () => {
        socket.write('HTTP/1.1 200 OK\r\ncontent-length: 1000\r\n\r\npartial');
        setTimeout(() => socket.destroy(), 20);
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    const events = await drain(
      new HttpAdapter().execute({ ...base, url: `http://127.0.0.1:${String(port)}/` }, new AbortController().signal),
    );
    server.close();
    expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'network' });
  });

  it('Given a response with timings, when it runs, then the connect timing is reported before the headers', async () => {
    const server = await captureServer();
    const events = await drain(
      new HttpAdapter().execute({ ...base, url: `${server.url}/` }, new AbortController().signal),
    );
    server.close();
    const types = events.map((event) => (event.type === 'timing' ? `timing:${event.phase}` : event.type));
    expect(types.indexOf('timing:connect')).toBeLessThan(types.indexOf('headers'));
  });
});

describe('error mapping', () => {
  it.each([
    ['ENOTFOUND', 'dns'],
    ['EAI_AGAIN', 'dns'],
    ['ECONNREFUSED', 'refused'],
    ['ETIMEDOUT', 'timeout'],
    ['ESOCKETTIMEDOUT', 'timeout'],
    ['DEPTH_ZERO_SELF_SIGNED_CERT', 'tls'],
    ['ERR_TLS_CERT_ALTNAME_INVALID', 'tls'],
    ['ERR_SSL_WRONG_VERSION_NUMBER', 'tls'],
    ['ECONNRESET', 'network'],
  ])('Given the error code %s, when mapped, then the kind is %s', (code, kind) => {
    expect(errorKind(Object.assign(new Error('x'), { code }))).toBe(kind);
  });

  it('Given an error without a code or something that is not an error, when mapped, then it is a network error with a text message', () => {
    expect(errorKind(new Error('x'))).toBe('network');
    expect(errorKind('text')).toBe('network');
    expect(errorKind(null)).toBe('network');
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage('plain')).toBe('plain');
  });
});

describe('event queue', () => {
  it('Given items pushed before and after the consumer waits, when iterated, then all arrive in order until it is closed', async () => {
    const queue = new EventQueue<number>();
    queue.push(1);
    queue.push(2);
    const seen: number[] = [];
    const reading = (async (): Promise<void> => {
      for await (const item of queue) seen.push(item);
    })();
    await new Promise((resolve) => setTimeout(resolve, 5));
    queue.push(3);
    queue.close();
    queue.push(4);
    await reading;
    expect(seen).toEqual([1, 2, 3]);
    expect(queue.size).toBe(0);
  });

  it('Given a queue that drains, when the consumer empties it, then onDrain fires once the last item is taken', async () => {
    const queue = new EventQueue<number>();
    let drained = 0;
    queue.onDrain = () => {
      drained += 1;
    };
    queue.push(1);
    queue.push(2);
    const iterator = queue[Symbol.asyncIterator]();
    await iterator.next();
    expect(drained).toBe(0);
    await iterator.next();
    expect(drained).toBe(1);
  });

  it('Given a consumer that is waiting, when the queue is closed, then the wait ends as done', async () => {
    const queue = new EventQueue<number>();
    const waiting = queue[Symbol.asyncIterator]().next();
    queue.close();
    expect((await waiting).done).toBe(true);
  });

  it('Given a closed queue with nothing left, when read, then it is done; closing twice is harmless', async () => {
    const queue = new EventQueue<number>();
    queue.close();
    queue.close();
    expect((await queue[Symbol.asyncIterator]().next()).done).toBe(true);
  });
});
