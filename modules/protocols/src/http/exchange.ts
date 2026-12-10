import type { Socket } from 'node:net';
import {
  DEFAULT_HTTP_OPTIONS,
  maskSensitiveHeaders,
  type CookieJar,
  type ExecutionContext,
  type ExecutionEvent,
  type HttpOptions,
  type ProxyProvider,
  type TlsProvider,
} from '@api-client/execution';
import { errorCode, errorKind, errorMessage } from './error-map.js';
import { EventQueue } from './event-queue.js';
import { nextHop, type Hop } from './redirect.js';
import { valuesOf, networkOf } from './response-info.js';
import { tlsOptions } from './tls-options.js';
import { openHop, type Destroy, type Incoming } from './transport.js';

/** Chunks held between the socket and the consumer; beyond this the socket is paused. */
const HIGH_WATER = 8;

const failure = (error: unknown): ExecutionEvent => ({
  type: 'error',
  kind: errorKind(error),
  message: errorMessage(error),
  code: errorCode(error),
});

/**
 * One request of the user from the first byte sent to the last byte received, including the redirects it follows:
 * every event goes to the queue, and exactly one of completed, error or cancelled ends it.
 */
export class Exchange {
  private readonly options: HttpOptions;
  private readonly started = performance.now();
  private finished = false;
  private followed = 0;
  private destroy: Destroy = () => undefined;
  /** The client certificate chosen for the hop that is on the wire (the last one, when redirects were followed). */
  private clientCertificate: string | undefined;
  private timer: NodeJS.Timeout | undefined;

  public constructor(
    private readonly context: ExecutionContext,
    private readonly signal: AbortSignal,
    private readonly queue: EventQueue<ExecutionEvent>,
    private readonly jar: CookieJar | undefined,
    private readonly tls?: TlsProvider,
    private readonly proxies?: ProxyProvider,
  ) {
    this.options = { ...DEFAULT_HTTP_OPTIONS, ...context.http };
  }

  public start(): void {
    const { context } = this;
    this.queue.push({
      type: 'started',
      method: context.method,
      url: context.url,
      headers: maskSensitiveHeaders(context.headers),
    });
    this.timer = setTimeout(
      () => {
        this.end({ type: 'error', kind: 'timeout', message: `No response within ${String(context.timeoutMs)} ms.` });
      },
      context.timeoutMs > 0 ? context.timeoutMs : 2 ** 31 - 1,
    );
    if (context.timeoutMs <= 0) this.timer.unref();
    this.signal.addEventListener('abort', this.onAbort, { once: true });
    if (this.signal.aborted) this.onAbort();
    else
      this.send({
        url: new URL(context.url),
        method: context.method,
        headers: context.headers,
        ...(context.body === undefined ? {} : { body: context.body }),
      });
  }

  private readonly onAbort = (): void => {
    this.end({ type: 'cancelled' });
  };

  /** Ends the exchange once: the event goes out, the timer and the listener go away, the connection is dropped. */
  private end(event: ExecutionEvent): void {
    if (this.finished) return;
    this.finished = true;
    clearTimeout(this.timer);
    this.signal.removeEventListener('abort', this.onAbort);
    this.queue.push(event);
    this.queue.close();
    this.destroy();
  }

  private fail(error: unknown): void {
    this.end(failure(error));
  }

  /** The Cookie header of the jar is added unless the user wrote one or the cookie jar is off. */
  private withCookies(hop: Hop): Hop {
    if (this.jar === undefined || !this.options.useCookieJar) return hop;
    if (hop.headers.some((header) => header.name.toLowerCase() === 'cookie')) return hop;
    const cookies = this.jar.cookieHeader(hop.url);
    return cookies === undefined ? hop : { ...hop, headers: [...hop.headers, { name: 'Cookie', value: cookies }] };
  }

  private send(requested: Hop): void {
    const hop = this.withCookies(requested);
    const material = this.tls?.forUrl(hop.url);
    this.clientCertificate = hop.url.protocol === 'https:' ? material?.certificateLabel : undefined;
    const proxy = this.proxies?.forUrl(hop.url);
    try {
      this.destroy = openHop(
        hop,
        {
          http: this.options,
          tls: tlsOptions(this.context.verifyTls, this.options, material),
          ...(proxy === undefined ? {} : { proxy }),
        },
        {
          onSocket: (socket) => {
            this.timings(socket);
          },
          onResponse: (incoming) => {
            this.respond(hop, incoming);
          },
          onError: (error) => {
            this.fail(error);
          },
        },
      );
    } catch (error) {
      this.fail(error);
    }
  }

  private timings(socket: Socket): void {
    const phase = (name: 'dns' | 'connect' | 'tls'): void => {
      this.queue.push({ type: 'timing', phase: name, ms: Math.round(performance.now() - this.started) });
    };
    socket.once('lookup', () => {
      phase('dns');
    });
    socket.once('connect', () => {
      phase('connect');
    });
    socket.once('secureConnect', () => {
      phase('tls');
    });
  }

  /** A response head: it is stored in the cookie jar, followed when it is a redirect, or streamed as the answer. */
  private respond(hop: Hop, incoming: Incoming): void {
    if (this.jar !== undefined && this.options.useCookieJar) {
      this.jar.store(hop.url, valuesOf(incoming.headers, 'set-cookie'));
    }
    let next: Hop | undefined;
    try {
      next = nextHop(hop, incoming.statusCode, valuesOf(incoming.headers, 'location')[0], this.options, this.followed);
    } catch (error) {
      this.fail(error);
      return;
    }
    if (next === undefined) {
      this.stream(incoming);
      return;
    }
    this.followed += 1;
    // A cancel destroys the stream, so an end of the body after it cannot start the next request.
    incoming.body.once('end', () => {
      this.send(next);
    });
    incoming.body.once('error', (error: unknown) => {
      this.fail(error);
    });
    incoming.body.resume();
  }

  private stream(incoming: Incoming): void {
    this.queue.push({
      type: 'headers',
      statusCode: incoming.statusCode,
      statusMessage: incoming.statusMessage,
      httpVersion: incoming.httpVersion,
      // The response is the user's own: its Headers and Cookies tabs show real values. Only what the request sent
      // (Authorization, Cookie) is masked in events.
      headers: incoming.headers,
      firstByteMs: Math.round(performance.now() - this.started),
      network: {
        ...networkOf(incoming.socket),
        ...(this.clientCertificate === undefined ? {} : { clientCertificate: this.clientCertificate }),
      },
    });
    let size = 0;
    this.queue.onDrain = () => {
      incoming.body.resume();
    };
    incoming.body.on('data', (chunk: Buffer) => {
      size += chunk.length;
      this.queue.push({ type: 'chunk', bytes: chunk });
      if (this.queue.size >= HIGH_WATER) incoming.body.pause();
    });
    incoming.body.on('end', () => {
      this.end({ type: 'completed', totalMs: Math.round(performance.now() - this.started), sizeBytes: size });
    });
    incoming.body.on('error', (error: unknown) => {
      this.fail(error);
    });
  }
}
