import type { ExecutionContext, ExecutionEvent } from '@api-client/execution';
import type { HttpAdapter } from '../index.js';

/** A GET request context for a URL, with a five second timeout; `extra` overrides any field. */
export const context = (url: string, extra: Partial<ExecutionContext> = {}): ExecutionContext => ({
  requestId: 'r',
  protocol: 'http',
  method: 'GET',
  url,
  headers: [],
  timeoutMs: 5000,
  ...extra,
});

/** Runs a request to its end and returns every event it produced. */
export async function drain(adapter: HttpAdapter, ctx: ExecutionContext): Promise<ExecutionEvent[]> {
  const events: ExecutionEvent[] = [];
  for await (const event of adapter.execute(ctx, new AbortController().signal)) events.push(event);
  return events;
}
