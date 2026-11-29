import type { ExecutionResult } from '@api-client/execution';
import { Router } from '@api-client/ipc';
import { profileMigrations } from '@api-client/profiles';
import { History } from '@api-client/requests';
import { SqliteHistoryRepository, requestMigrations } from '@api-client/requests/adapters';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it, vi } from 'vitest';
import type { SendInputMessage } from '../shared/execution-channels.js';
import { DEFAULT_WORKSPACE } from '../shared/history-channels.js';
import { createSendObserver, registerHistoryChannels } from './history-ipc.js';
import { ResponseBodies } from './response-bodies.js';

const message = (overrides: Partial<SendInputMessage> = {}): SendInputMessage => ({
  requestId: 'r1',
  method: 'GET',
  url: 'https://api.test/items',
  headers: [{ name: 'Accept', value: '*/*' }],
  ...overrides,
});

const completed = (overrides: Partial<NonNullable<ExecutionResult['response']>> = {}): ExecutionResult => ({
  requestId: 'r1',
  outcome: 'completed',
  response: {
    statusCode: 200,
    statusMessage: 'OK',
    httpVersion: '1.1',
    headers: [{ name: 'Content-Type', value: 'text/plain' }],
    sizeBytes: 5,
    totalMs: 12,
    bodyFile: '/tmp/body',
    timings: {},
    ...overrides,
  },
});

interface Harness {
  call(channel: string, request: unknown): Promise<unknown>;
  observe: ReturnType<typeof createSendObserver>;
  bodies: ResponseBodies;
  written: Uint8Array[];
  history: History;
  dispose(): void;
}

async function harness(options: { profile?: () => string; files?: Record<string, string> } = {}): Promise<Harness> {
  const db = await createTestDatabase([...profileMigrations, ...requestMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  const history = new History({
    repository: new SqliteHistoryRepository(db.connection),
    clock: { now: () => new Date(Date.UTC(2026, 10, 29, 12, 0, (n += 1))) },
    ids: { next: () => `h${String(n)}` },
  });
  const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
  const bodies = new ResponseBodies();
  const written: Uint8Array[] = [];
  const host = {
    readFile: (path: string): Promise<Uint8Array> => {
      const text = options.files?.[path];
      return text === undefined ? Promise.reject(new Error('gone')) : Promise.resolve(new TextEncoder().encode(text));
    },
    writeBodyFile: (bytes: Uint8Array): Promise<string> => {
      written.push(bytes);
      return Promise.resolve(`/tmp/history-${String(written.length)}`);
    },
  };
  const profile = options.profile ?? ((): string => 'p1');
  registerHistoryChannels(router, history, profile, bodies, host);
  return {
    call: (channel, request) => router.handle(channel, 'app://bundle/', request),
    observe: createSendObserver(history, profile, host),
    bodies,
    written,
    history,
    dispose: () => {
      db.dispose();
    },
  };
}

interface Listed {
  value: { entries: { id: string; method: string; statusCode?: number; outcome: string }[] };
}

describe('recording sends', () => {
  it('Given a finished send, when observed, then the history lists it with its status and the default workspace', async () => {
    const h = await harness({ files: { '/tmp/body': 'hello' } });
    await h.observe(message(), completed());
    const listed = (await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed;
    expect(listed.value.entries).toMatchObject([{ method: 'GET', statusCode: 200, outcome: 'completed' }]);
    h.dispose();
  });

  it('Given a send from a workspace and one that failed, when observed, then each is kept in its place', async () => {
    const h = await harness();
    await h.observe(message({ workspaceId: 'w2' }), {
      requestId: 'r2',
      outcome: 'failed',
      error: { kind: 'dns', message: 'no host' },
    });
    const listed = (await h.call('history.list', { workspaceId: 'w2', filter: {}, page: 0 })) as Listed;
    expect(listed.value.entries).toMatchObject([{ outcome: 'failed' }]);
    expect(listed.value.entries[0]?.statusCode).toBeUndefined();
    h.dispose();
  });

  it('Given a body larger than the storage limit, when observed, then the entry is kept without reading the body', async () => {
    const h = await harness();
    await h.observe(message(), completed({ sizeBytes: 5_000_000 }));
    const listed = (await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed;
    expect(listed.value.entries).toHaveLength(1);
    h.dispose();
  });

  it('Given a body file that is gone or a session that is locked, when observed, then nothing is recorded and nothing throws', async () => {
    const gone = await harness();
    await gone.observe(message(), completed());
    expect(gone.history.list({ profileId: 'p1', workspaceId: DEFAULT_WORKSPACE }, {})).toEqual([]);
    gone.dispose();
    const locked = await harness({
      files: { '/tmp/body': 'x' },
      profile: () => {
        throw new Error('There is no open session.');
      },
    });
    await locked.observe(message(), completed());
    locked.dispose();
  });

  it('Given a request with a body and no certificate check, when observed, then it is kept as it was sent', async () => {
    const h = await harness({ files: { '/tmp/body': 'hi' } });
    await h.observe(
      message({
        body: { schemaVersion: 1, mode: 'raw', language: 'json', text: '{}', allowComments: false },
        verifyTls: false,
      }),
      completed(),
    );
    const id = ((await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed).value
      .entries[0]?.id;
    expect(await h.call('history.open', { id })).toMatchObject({
      value: { found: true, request: { body: { mode: 'raw' }, verifyTls: false } },
    });
    h.dispose();
  });
});

describe('history channels', () => {
  it('Given a recorded entry with a stored body, when opened, then the result is readable like a finished request', async () => {
    const h = await harness({ files: { '/tmp/body': 'hello' } });
    await h.observe(message(), completed());
    const id = ((await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed).value
      .entries[0]?.id;
    const opened = (await h.call('history.open', { id })) as {
      value: {
        found: boolean;
        bodyStored: boolean;
        result: { requestId: string; response: { bodyFile: string; statusCode: number } };
      };
    };
    expect(opened.value).toMatchObject({
      found: true,
      bodyStored: true,
      result: { response: { statusCode: 200, bodyFile: '/tmp/history-1' } },
    });
    expect(new TextDecoder().decode(h.written[0])).toBe('hello');
    expect(h.bodies.get(opened.value.result.requestId)).toMatchObject({ file: '/tmp/history-1', sizeBytes: 5 });
    h.dispose();
  });

  it('Given an entry without a stored body or without a response, when opened, then the viewer finds no body and failures show their message', async () => {
    const h = await harness();
    await h.observe(message(), completed({ sizeBytes: 5_000_000 }));
    await h.observe(message(), { requestId: 'r2', outcome: 'cancelled' });
    await h.observe(message(), { requestId: 'r3', outcome: 'failed', error: { kind: 'tls', message: 'bad cert' } });
    const ids = (
      (await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed
    ).value.entries.map((e) => e.id);
    const [failedId, cancelledId, bigId] = ids;
    expect(await h.call('history.open', { id: bigId })).toMatchObject({
      value: { found: true, bodyStored: false, result: { response: { bodyFile: '' } } },
    });
    expect(await h.call('history.open', { id: failedId })).toMatchObject({
      value: { found: true, result: { outcome: 'failed', error: { message: 'bad cert' } } },
    });
    expect(await h.call('history.open', { id: cancelledId })).toMatchObject({
      value: { result: { outcome: 'cancelled', error: { message: 'The request did not complete.' } } },
    });
    h.dispose();
  });

  it('Given an unknown id, when opened or compared, then the answer says it was not found', async () => {
    const h = await harness();
    expect(await h.call('history.open', { id: 'nope' })).toEqual({ ok: true, value: { found: false } });
    expect(await h.call('history.compare', { left: 'a', right: 'b' })).toEqual({ ok: true, value: { found: false } });
    h.dispose();
  });

  it('Given selected entries, when deleted and the workspace is cleared, then the counts come back', async () => {
    const h = await harness({ files: { '/tmp/body': 'x' } });
    for (let i = 0; i < 3; i++) await h.observe(message(), completed());
    const ids = (
      (await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed
    ).value.entries.map((e) => e.id);
    expect(await h.call('history.delete', { ids: [ids[0]] })).toEqual({ ok: true, value: { removed: 1 } });
    expect(await h.call('history.clear', { workspaceId: DEFAULT_WORKSPACE })).toEqual({
      ok: true,
      value: { removed: 2 },
    });
    h.dispose();
  });

  it('Given two entries, when compared, then the request, response and body differences come back; without bodies there is no body diff', async () => {
    const h = await harness({ files: { '/tmp/body': 'one\ntwo' } });
    await h.observe(message(), completed());
    await h.observe(message({ method: 'POST' }), completed());
    const [b, a] = ((await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed)
      .value.entries;
    const compared = (await h.call('history.compare', { left: a?.id, right: b?.id })) as {
      value: { found: boolean; request: { field: string; same: boolean }[]; body?: unknown[] };
    };
    expect(compared.value.request.find((r) => r.field === 'Method')?.same).toBe(false);
    expect(compared.value.body).toHaveLength(2);
    await h.observe(message(), completed({ sizeBytes: 5_000_000 }));
    const ids = (
      (await h.call('history.list', { workspaceId: DEFAULT_WORKSPACE, filter: {}, page: 0 })) as Listed
    ).value.entries.map((e) => e.id);
    const withoutBody = (await h.call('history.compare', { left: ids[0], right: ids[1] })) as {
      value: { body?: unknown };
    };
    expect(withoutBody.value.body).toBeUndefined();
    h.dispose();
  });

  describe('comparing with the previous response', () => {
    const ask = (h: Harness, extra: object = {}): Promise<unknown> =>
      h.call('history.comparePrevious', {
        workspaceId: DEFAULT_WORKSPACE,
        method: 'GET',
        url: 'https://api.test/items',
        ...extra,
      });

    it('Given a request sent twice, when compared, then the summary and the body differences come back', async () => {
      const h = await harness({ files: { '/tmp/body': '{"a":1}' } });
      await h.observe(message(), completed({ totalMs: 10, statusCode: 200 }));
      await h.observe(message(), completed({ totalMs: 25, statusCode: 201, statusMessage: 'Created' }));
      const compared = (await ask(h)) as {
        value: {
          found: boolean;
          summary: { statusChanged: boolean; deltaMs: number; removedLines: number };
          body: unknown[];
        };
      };
      expect(compared.value.found).toBe(true);
      expect(compared.value.summary).toMatchObject({ statusChanged: true, deltaMs: 15, removedLines: 0 });
      expect(compared.value.body).toHaveLength(3);
      h.dispose();
    });

    it('Given volatile headers, when the option is on, then they are listed as differences', async () => {
      const h = await harness({ files: { '/tmp/body': 'x' } });
      await h.observe(message(), completed({ headers: [{ name: 'Date', value: 'Mon' }] }));
      await h.observe(message(), completed({ headers: [{ name: 'Date', value: 'Tue' }] }));
      const rows = async (extra: object): Promise<string[]> =>
        ((await ask(h, extra)) as { value: { response: { field: string }[] } }).value.response.map((r) => r.field);
      expect(await rows({})).not.toContain('Response header date');
      expect(await rows({ includeVolatile: true })).toContain('Response header date');
      h.dispose();
    });

    it('Given no previous response or a previous without a stored body, when compared, then the reason comes back', async () => {
      const h = await harness({ files: { '/tmp/body': 'x' } });
      expect(await ask(h)).toEqual({ ok: true, value: { found: false, reason: 'no-previous' } });
      await h.observe(message(), completed({ sizeBytes: 5_000_000 }));
      await h.observe(message(), completed());
      expect(await ask(h)).toEqual({ ok: true, value: { found: false, reason: 'body-not-stored' } });
      h.dispose();
    });

    it('Given bodies too long to compare line by line, when compared, then the answer has no body diff and no line counts', async () => {
      const long = Array.from({ length: 2500 }, (_, i) => String(i)).join('\n');
      const h = await harness({ files: { '/tmp/body': long } });
      await h.observe(message(), completed());
      await h.observe(message(), completed());
      const compared = (await ask(h)) as { value: { body?: unknown; summary: { removedLines?: number } } };
      expect(compared.value.body).toBeUndefined();
      expect(compared.value.summary.removedLines).toBeUndefined();
      h.dispose();
    });
  });

  it('Given the settings, when read, saved and saved with invalid limits, then the answers follow', async () => {
    const h = await harness();
    expect(await h.call('history.settings', {})).toEqual({
      ok: true,
      value: { saveResponses: true, maxEntries: 1000, maxAgeDays: 90 },
    });
    expect(await h.call('history.saveSettings', { saveResponses: false, maxEntries: 50, maxAgeDays: 7 })).toEqual({
      ok: true,
      value: { ok: true, settings: { saveResponses: false, maxEntries: 50, maxAgeDays: 7 } },
    });
    expect(await h.call('history.saveSettings', { saveResponses: true, maxEntries: 0, maxAgeDays: 7 })).toMatchObject({
      value: { ok: false },
    });
    h.dispose();
  });

  it('Given a failure that is not a missing entry or a bad limit, when opening, comparing or saving settings, then it is not hidden', async () => {
    const h = await harness();
    const boom = (): never => {
      throw new Error('boom');
    };
    vi.spyOn(h.history, 'open').mockImplementation(boom);
    vi.spyOn(h.history, 'compare').mockImplementation(boom);
    vi.spyOn(h.history, 'saveSettings').mockImplementation(boom);
    expect(await h.call('history.open', { id: 'x' })).toEqual({ ok: false, code: 'HANDLER_FAILED' });
    expect(await h.call('history.compare', { left: 'a', right: 'b' })).toEqual({ ok: false, code: 'HANDLER_FAILED' });
    expect(await h.call('history.saveSettings', { saveResponses: true, maxEntries: 1, maxAgeDays: 1 })).toEqual({
      ok: false,
      code: 'HANDLER_FAILED',
    });
    h.dispose();
  });
});
