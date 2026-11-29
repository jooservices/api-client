import type { ExecutionResult, SendInput } from '@api-client/execution';
import { Router } from '@api-client/ipc';
import { ConsoleService } from '@api-client/scripting';
import { describe, expect, it } from 'vitest';
import type { SendInputMessage } from '../shared/execution-channels.js';
import { createConsoleObserver, registerConsoleChannels } from './console-ipc.js';

const message: SendInputMessage = {
  requestId: 'r1',
  method: 'POST',
  url: 'https://api.test/items?token=abc',
  headers: [],
};

const notes = { resolved: message, report: { undefinedNames: [], cycles: [] } };

const input: SendInput = {
  requestId: 'r1',
  method: 'POST',
  url: message.url,
  headers: [
    { name: 'Authorization', value: 'Bearer top-secret-value' },
    { name: 'Content-Type', value: 'application/json' },
  ],
  body: new TextEncoder().encode('{"a":1}'),
};

const completed = (sizeBytes = 8): ExecutionResult => ({
  requestId: 'r1',
  outcome: 'completed',
  response: {
    statusCode: 200,
    statusMessage: 'OK',
    httpVersion: '1.1',
    headers: [{ name: 'Set-Cookie', value: 'session=abc' }],
    sizeBytes,
    totalMs: 12,
    bodyFile: '/tmp/body',
    timings: {},
  },
});

function harness(readFile: (path: string) => Promise<Uint8Array>): {
  console_: ConsoleService;
  observe: ReturnType<typeof createConsoleObserver>;
  call(channel: string, request: unknown): Promise<unknown>;
} {
  const console_ = new ConsoleService();
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  registerConsoleChannels(router, console_);
  return {
    console_,
    observe: createConsoleObserver(console_, { readFile }, () => new Date('2026-11-28T10:00:00Z')),
    call: (channel, request) => router.handle(channel, 'app://bundle/', request),
  };
}

const body = (text: string) => () => Promise.resolve(new TextEncoder().encode(text));

describe('console channels', () => {
  it('Given a finished send, when the console is listed, then the entry has the request, the response body and masked secrets', async () => {
    const h = harness(body('{"id":1}'));
    await h.observe(message, completed(), input, notes);
    const listed = (await h.call('console.list', {})) as {
      value: {
        views: {
          entry: { url: string; requestHeaders: { value: string }[]; responseBody: { text: string } };
          masked: boolean;
        }[];
        dropped: number;
      };
    };
    const [view] = listed.value.views;
    expect(listed.value.dropped).toBe(0);
    expect(view?.masked).toBe(true);
    expect(view?.entry.url).toBe('https://api.test/items?token=***');
    expect(view?.entry.requestHeaders[0]?.value).toBe('***');
    expect(view?.entry.responseBody.text).toBe('{"id":1}');
  });

  it('Given an entry, when the raw values are asked for, then they are shown unmasked; an unknown id gives nothing', async () => {
    const h = harness(body('x'));
    await h.observe(message, completed(), input, notes);
    const id = h.console_.list().views[0]?.entry.id ?? '';
    const raw = (await h.call('console.raw', { id })) as { value: { view: { masked: boolean; rawRequest: string } } };
    expect(raw.value.view.masked).toBe(false);
    expect(raw.value.view.rawRequest).toContain('Authorization: Bearer top-secret-value');
    expect(await h.call('console.raw', { id: 'nope' })).toEqual({ ok: true, value: {} });
  });

  it('Given entries, when the console is cleared, then the list is empty', async () => {
    const h = harness(body('x'));
    await h.observe(message, completed(), input, notes);
    expect(await h.call('console.clear', {})).toEqual({ ok: true, value: {} });
    expect(h.console_.list().views).toEqual([]);
  });

  it('Given a body that is too large or cannot be read, when the send is recorded, then the entry is kept without the text', async () => {
    const large = harness(() => Promise.reject(new Error('must not be read')));
    await large.observe(message, completed(10_000_000), input, notes);
    expect(large.console_.list().views[0]?.entry.responseBody).toMatchObject({ omitted: 'large' });
    const gone = harness(() => Promise.reject(new Error('gone')));
    await gone.observe(message, completed(), input, notes);
    expect(gone.console_.list().views[0]?.entry.responseBody).toMatchObject({ omitted: 'large' });
  });

  it('Given a send that failed and a send without headers in its input, when recorded, then they are errors with the message', async () => {
    const h = harness(body(''));
    await h.observe(
      message,
      { requestId: 'r1', outcome: 'failed', error: { kind: 'dns', message: 'ENOTFOUND' } },
      { requestId: 'r1', method: 'GET', url: message.url },
      notes,
    );
    expect(h.console_.list().views[0]?.entry).toMatchObject({
      level: 'error',
      errorMessage: 'ENOTFOUND',
      requestHeaders: [],
    });
  });
});

describe('variable warnings', () => {
  it('Given a send with an undefined and a circular variable, when it is recorded, then the entry is a warning with both notes and the resolved url', async () => {
    const h = harness(body('{}'));
    const resolved = { ...message, url: 'https://api.test/{{missing}}' };
    await h.observe(message, completed(), input, {
      resolved,
      report: { undefinedNames: ['missing'], cycles: ['loop'] },
    });
    const entry = h.console_.list().views[0]?.entry;
    expect(entry?.level).toBe('warn');
    expect(entry?.url).toBe('https://api.test/{{missing}}');
    expect(entry?.warnings).toEqual([
      'Undefined variable {{missing}}: it was sent as written.',
      'Variable {{loop}} refers to itself: it was sent as written.',
    ]);
  });
});
