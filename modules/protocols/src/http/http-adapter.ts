import type {
  CookieJar,
  ExecutionContext,
  ExecutionEvent,
  ProtocolAdapter,
  ProxyProvider,
  TlsProvider,
} from '@api-client/execution';
import { EventQueue } from './event-queue.js';
import { Exchange } from './exchange.js';

export interface HttpAdapterDependencies {
  /** The cookies of the application; without it no cookie is sent or stored. */
  readonly jar?: CookieJar;
  /** The cookies of one request; when it answers, it takes the place of `jar` (the executor keeps one jar per send). */
  readonly jarFor?: (context: ExecutionContext) => CookieJar | undefined;
  /** The CA and client certificates of one request; without them Node's own authorities are used and none is sent. */
  readonly tlsFor?: (context: ExecutionContext) => TlsProvider | undefined;
  /** The proxy policy of one request; without it every hop connects directly. */
  readonly proxyFor?: (context: ExecutionContext) => ProxyProvider | undefined;
}

/**
 * HTTP and HTTPS on Node's own stack (HTTP/1.1 and HTTP/2). postman-runtime boots a script sandbox per run (about
 * 400 ms, ADR-005) and its abort does not stop a request in flight, so it cannot meet the 10 ms overhead and
 * cancellation requirements; it stays for scripts and authorization.
 */
export class HttpAdapter implements ProtocolAdapter {
  public readonly protocol = 'http';

  public constructor(private readonly dependencies: HttpAdapterDependencies = {}) {}

  public execute(context: ExecutionContext, signal: AbortSignal): AsyncIterable<ExecutionEvent> {
    const queue = new EventQueue<ExecutionEvent>();
    new Exchange(
      context,
      signal,
      queue,
      this.dependencies.jarFor?.(context) ?? this.dependencies.jar,
      this.dependencies.tlsFor?.(context),
      this.dependencies.proxyFor?.(context),
    ).start();
    return queue;
  }
}
