import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import {
  maskSensitiveHeaders,
  type ExecutionContext,
  type ExecutionEvent,
  type Header,
  type ProtocolAdapter,
} from '@api-client/execution';
import { errorKind, errorMessage } from './error-map.js';
import { EventQueue } from './event-queue.js';

/** Chunks held between the socket and the consumer; beyond this the socket is paused. */
const HIGH_WATER = 8;

const headersOf = (response: IncomingMessage): Header[] => {
  const headers: Header[] = [];
  for (let index = 0; index < response.rawHeaders.length; index += 2) {
    headers.push({ name: String(response.rawHeaders[index]), value: String(response.rawHeaders[index + 1]) });
  }
  return headers;
};

/**
 * HTTP and HTTPS on Node's own stack. postman-runtime boots a script sandbox per run (about 400 ms, ADR-005) and its
 * abort does not stop a request in flight, so it cannot meet the 10 ms overhead and cancellation requirements; it
 * stays for scripts and authorization.
 */
export class HttpAdapter implements ProtocolAdapter {
  public readonly protocol = 'http';

  public execute(context: ExecutionContext, signal: AbortSignal): AsyncIterable<ExecutionEvent> {
    const queue = new EventQueue<ExecutionEvent>();
    this.run(context, signal, queue);
    return queue;
  }

  private run(context: ExecutionContext, signal: AbortSignal, queue: EventQueue<ExecutionEvent>): void {
    const started = performance.now();
    const url = new URL(context.url);
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    queue.push({
      type: 'started',
      method: context.method,
      url: context.url,
      headers: maskSensitiveHeaders(context.headers),
    });
    // Node adds no default headers when the header list is given as an array, so Host is added unless the user set it.
    const hasHost = context.headers.some((header) => header.name.toLowerCase() === 'host');
    const sent = hasHost ? context.headers : [{ name: 'Host', value: url.host }, ...context.headers];
    const flat = sent.flatMap((header) => [header.name, header.value]);
    const request = send(url, { method: context.method, headers: flat });
    let finished = false;
    const finish = (event: ExecutionEvent): void => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      queue.push(event);
      queue.close();
    };
    const onAbort = (): void => {
      finish({ type: 'cancelled' });
      request.destroy();
    };
    const timer = setTimeout(
      () => {
        finish({ type: 'error', kind: 'timeout', message: `No response within ${String(context.timeoutMs)} ms.` });
        request.destroy();
      },
      context.timeoutMs > 0 ? context.timeoutMs : 2 ** 31 - 1,
    );
    if (context.timeoutMs <= 0) timer.unref();
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
    request.on('socket', (socket) => {
      socket.once('lookup', () => {
        queue.push({ type: 'timing', phase: 'dns', ms: Math.round(performance.now() - started) });
      });
      socket.once('connect', () => {
        queue.push({ type: 'timing', phase: 'connect', ms: Math.round(performance.now() - started) });
      });
    });
    request.on('response', (response) => {
      queue.push({
        type: 'headers',
        statusCode: Number(response.statusCode),
        statusMessage: String(response.statusMessage),
        httpVersion: response.httpVersion,
        headers: maskSensitiveHeaders(headersOf(response)),
      });
      let size = 0;
      queue.onDrain = () => {
        response.resume();
      };
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        queue.push({ type: 'chunk', bytes: chunk });
        if (queue.size >= HIGH_WATER) response.pause();
      });
      response.on('end', () => {
        finish({ type: 'completed', totalMs: Math.round(performance.now() - started), sizeBytes: size });
      });
      response.on('error', (error) => {
        finish({ type: 'error', kind: errorKind(error), message: errorMessage(error) });
      });
    });
    request.on('error', (error) => {
      finish({ type: 'error', kind: errorKind(error), message: errorMessage(error) });
    });
    if (context.body === undefined) request.end();
    else request.end(context.body);
  }
}
