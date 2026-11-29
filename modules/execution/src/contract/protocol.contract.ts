import { startCorpusServer, type CorpusServer } from '@api-client/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProtocolAdapter } from '../application/index.js';
import type { ExecutionContext, ExecutionEvent } from '../domain/index.js';

const MEGABYTE = 1024 * 1024;

interface Collected {
  readonly events: ExecutionEvent[];
  readonly bytes: number;
  readonly body: string;
  readonly peakRss: number;
}

/** Runs the adapter to the end and keeps only what the contract needs: events, byte count and a small body. */
async function collect(
  adapter: ProtocolAdapter,
  context: ExecutionContext,
  signal: AbortSignal = new AbortController().signal,
  keepBody = true,
): Promise<Collected> {
  const events: ExecutionEvent[] = [];
  const parts: Buffer[] = [];
  let bytes = 0;
  const start = process.memoryUsage().rss;
  let peakRss = 0;
  for await (const event of adapter.execute(context, signal)) {
    if (event.type === 'chunk') {
      bytes += event.bytes.length;
      if (keepBody) parts.push(Buffer.from(event.bytes));
      peakRss = Math.max(peakRss, process.memoryUsage().rss - start);
    } else {
      events.push(event);
    }
  }
  return { events, bytes, body: Buffer.concat(parts).toString('utf8'), peakRss };
}

const context = (url: string, extra: Partial<ExecutionContext> = {}): ExecutionContext => ({
  requestId: 'r1',
  protocol: 'http',
  method: 'GET',
  url,
  headers: [],
  timeoutMs: 0,
  ...extra,
});

const types = (events: readonly ExecutionEvent[]): string[] => events.map((event) => event.type);

/**
 * The protocol contract: every adapter that executes requests over http URLs must pass it. It covers events, header
 * masking, cancellation, timeouts, typed errors and bounded memory for a 200 MB response.
 */
export function defineProtocolContract(name: string, create: () => ProtocolAdapter): void {
  describe(`${name} passes the protocol contract`, () => {
    let server: CorpusServer;
    beforeAll(async () => {
      server = await startCorpusServer();
    });
    afterAll(async () => {
      await server.close();
    });

    it('Given a plain request, when it runs, then started, headers, chunks and completed arrive in order', async () => {
      const { events, body } = await collect(create(), context(`${server.baseUrl}/echo?a=1`));
      expect(types(events)).toEqual(expect.arrayContaining(['started', 'headers', 'completed']));
      expect(events[0]?.type).toBe('started');
      expect(events.at(-1)?.type).toBe('completed');
      expect(events.find((event) => event.type === 'headers')).toMatchObject({ statusCode: 200 });
      expect(JSON.parse(body)).toMatchObject({ method: 'GET', query: '?a=1' });
    });

    it('Given custom headers, when it runs, then the server gets them as set and the events show credentials masked', async () => {
      const headers = [
        { name: 'X-One', value: '1' },
        { name: 'Authorization', value: 'Bearer very-private-value' },
      ];
      const { events, body } = await collect(create(), context(`${server.baseUrl}/echo`, { headers }));
      expect(JSON.parse(body)).toMatchObject({
        headers: { 'x-one': '1', authorization: 'Bearer very-private-value' },
      });
      expect(JSON.stringify(events)).not.toContain('very-private-value');
      expect(events[0]).toMatchObject({
        headers: [
          { name: 'X-One', value: '1' },
          { name: 'Authorization', value: '***' },
        ],
      });
    });

    it('Given a response that sets a cookie, when it runs, then the headers event carries the real value for the Cookies tab', async () => {
      const { events } = await collect(create(), context(`${server.baseUrl}/cookie`));
      const head = events.find((event) => event.type === 'headers');
      const headers = head?.type === 'headers' ? head.headers : [];
      expect(headers).toContainEqual({ name: 'set-cookie', value: 'session=abc123; Path=/' });
    });

    it('Given a custom method, when it runs, then it is sent as it is', async () => {
      const { body } = await collect(create(), context(`${server.baseUrl}/echo`, { method: 'PURGE' }));
      expect(JSON.parse(body)).toMatchObject({ method: 'PURGE' });
    });

    it('Given a request in flight, when it is cancelled, then the call is aborted at once and the last event is cancelled', async () => {
      const controller = new AbortController();
      const arrived = server.nextRequest('/delay');
      const started = performance.now();
      const running = collect(create(), context(`${server.baseUrl}/delay?ms=3000`), controller.signal);
      await arrived;
      controller.abort();
      const { events } = await running;
      expect(events.at(-1)?.type).toBe('cancelled');
      expect(performance.now() - started).toBeLessThan(2000);
    });

    it('Given a signal that is already aborted, when it runs, then it ends cancelled', async () => {
      const controller = new AbortController();
      controller.abort();
      const { events } = await collect(create(), context(`${server.baseUrl}/echo`), controller.signal);
      expect(events.at(-1)?.type).toBe('cancelled');
    });

    it('Given a timeout shorter than the response, when it runs, then the error is typed timeout', async () => {
      const { events } = await collect(create(), context(`${server.baseUrl}/delay?ms=3000`, { timeoutMs: 200 }));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'timeout' });
    });

    it('Given a refused connection, when it runs, then the error is typed refused', async () => {
      const closed = await startCorpusServer();
      const url = closed.baseUrl;
      await closed.close();
      const { events } = await collect(create(), context(`${url}/echo`));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'refused' });
    });

    it('Given a host that does not exist, when it runs, then the error is typed dns', async () => {
      const { events } = await collect(create(), context('http://no-such-host.invalid/'));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'dns' });
    });

    it('Given a TLS handshake with a server that speaks plain http, when it runs, then the error is typed tls', async () => {
      const { events } = await collect(create(), context(server.baseUrl.replace('http:', 'https:') + '/echo'));
      expect(events.at(-1)).toMatchObject({ type: 'error', kind: 'tls' });
    });

    it('Given a 200 MB response, when it is streamed, then every byte arrives and memory stays bounded', async () => {
      const { events, bytes, peakRss } = await collect(
        create(),
        context(`${server.baseUrl}/stream?mb=200`),
        undefined,
        false,
      );
      expect(events.at(-1)).toMatchObject({ type: 'completed', sizeBytes: 200 * MEGABYTE });
      expect(bytes).toBe(200 * MEGABYTE);
      expect(peakRss).toBeLessThan(150 * MEGABYTE);
    }, 120_000);
  });
}
