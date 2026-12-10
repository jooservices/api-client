import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { snapshotOf, type ExecutionEvent } from '@api-client/execution';
import { describe, expect, it } from 'vitest';
import { HttpAdapter } from '../index.js';

async function drain(iterable: AsyncIterable<ExecutionEvent>): Promise<ExecutionEvent[]> {
  const events: ExecutionEvent[] = [];
  for await (const event of iterable) events.push(event);
  return events;
}

describe('Desktop request agent', () => {
  it('Given an API without CORS headers, when it is sent from the desktop app, then it succeeds', async () => {
    const server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'text/plain' });
      response.end('ok');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const context = snapshotOf({
        requestId: 'cors',
        method: 'GET',
        url: `http://127.0.0.1:${String(port)}/`,
        headers: [{ name: 'Origin', value: 'https://app.example' }],
      });
      const events = await drain(new HttpAdapter().execute(context, new AbortController().signal));
      const head = events.find((event) => event.type === 'headers');
      expect(context.agent).toBe('desktop');
      expect(head).toMatchObject({ type: 'headers', statusCode: 200 });
      expect(JSON.stringify(head)).not.toMatch(/access-control-allow-origin/i);
      expect(events.at(-1)).toMatchObject({ type: 'completed' });
    } finally {
      server.close();
    }
  });
});
