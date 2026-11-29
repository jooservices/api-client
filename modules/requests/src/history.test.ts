import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { SqliteHistoryRepository, requestMigrations } from './adapters/index.js';
import {
  DEFAULT_HISTORY_SETTINGS,
  History,
  HistoryEntryNotFoundError,
  InvalidHistorySettingsError,
  LINE_DIFF_LIMIT,
  NO_BODY,
  assertValidSettings,
  dayLabel,
  diffLines,
  diffRequests,
  diffResponses,
  expiredIds,
  groupByDay,
  requestFromSent,
  type FinishedSend,
  type HistoryResponse,
  type HistorySettings,
  type SentRequest,
} from './index.js';

const sent = (overrides: Partial<SentRequest> = {}): SentRequest => ({
  method: 'GET',
  url: 'https://api.test/items?page=1',
  headers: [{ name: 'Accept', value: 'application/json' }],
  body: NO_BODY,
  verifyTls: true,
  ...overrides,
});

const response = (overrides: Partial<HistoryResponse> = {}): HistoryResponse => ({
  statusCode: 200,
  statusMessage: 'OK',
  httpVersion: '1.1',
  headers: [{ name: 'Content-Type', value: 'application/json' }],
  sizeBytes: 12,
  totalMs: 30,
  ...overrides,
});

const done = (overrides: Partial<FinishedSend> = {}): FinishedSend => ({
  outcome: 'completed',
  response: response(),
  errorMessage: undefined,
  ...overrides,
});

describe('retention', () => {
  const NOW = new Date('2026-11-29T12:00:00Z');
  const settings: HistorySettings = { saveResponses: true, maxEntries: 2, maxAgeDays: 10 };

  it('Given entries beyond the maximum count, when pruned, then the oldest of them go', () => {
    const entries = [
      { id: 'a', sentAt: '2026-11-29T10:00:00Z' },
      { id: 'b', sentAt: '2026-11-29T09:00:00Z' },
      { id: 'c', sentAt: '2026-11-29T08:00:00Z' },
    ];
    expect(expiredIds(entries, settings, NOW)).toEqual(['c']);
  });

  it('Given entries older than the maximum age, when pruned, then they go whatever the count', () => {
    const entries = [
      { id: 'new', sentAt: '2026-11-28T10:00:00Z' },
      { id: 'old', sentAt: '2026-11-01T10:00:00Z' },
    ];
    expect(expiredIds(entries, settings, NOW)).toEqual(['old']);
  });

  it('Given entries within both limits, when pruned, then nothing goes', () => {
    expect(expiredIds([{ id: 'a', sentAt: '2026-11-29T10:00:00Z' }], settings, NOW)).toEqual([]);
  });

  it('Given limits that are not whole numbers in range, when checked, then they are refused', () => {
    expect(() => assertValidSettings({ ...settings, maxEntries: 0 })).toThrow(InvalidHistorySettingsError);
    expect(() => assertValidSettings({ ...settings, maxEntries: 1.5 })).toThrow(InvalidHistorySettingsError);
    expect(() => assertValidSettings({ ...settings, maxAgeDays: 4000 })).toThrow(InvalidHistorySettingsError);
    expect(assertValidSettings(settings)).toBe(settings);
  });
});

describe('days', () => {
  const NOW = new Date(2026, 10, 29, 15, 0);

  it('Given moments of today, yesterday and earlier, when labelled, then Today, Yesterday and the date come back', () => {
    expect(dayLabel(new Date(2026, 10, 29, 1, 0).toISOString(), NOW)).toBe('Today');
    expect(dayLabel(new Date(2026, 10, 28, 23, 0).toISOString(), NOW)).toBe('Yesterday');
    expect(dayLabel(new Date(2026, 9, 5, 9, 0).toISOString(), NOW)).toBe('2026-10-05');
  });

  it('Given entries newest first, when grouped, then each day is one group in the same order', () => {
    const at = (day: number, hour: number): { sentAt: string } => ({
      sentAt: new Date(2026, 10, day, hour).toISOString(),
    });
    const groups = groupByDay([at(29, 14), at(29, 9), at(28, 20), at(20, 8)], NOW);
    expect(groups.map((g) => [g.label, g.entries.length])).toEqual([
      ['Today', 2],
      ['Yesterday', 1],
      ['2026-11-20', 1],
    ]);
    expect(groupByDay([], NOW)).toEqual([]);
  });
});

describe('opening an entry as a draft', () => {
  it('Given a sent request, when reopened, then the draft has the method, URL, query rows, headers, body and certificate setting', () => {
    const draft = requestFromSent(
      sent({ method: 'PATCH', verifyTls: false, headers: [{ name: 'X-A', value: '1' }], url: 'https://h.test/p?a=1' }),
    );
    expect(draft).toMatchObject({ method: 'PATCH', url: 'https://h.test/p?a=1', verifyTls: false, body: NO_BODY });
    expect(draft.params).toEqual([{ enabled: true, key: 'a', value: '1', description: '' }]);
    expect(draft.headers).toEqual([{ enabled: true, key: 'X-A', value: '1', description: '' }]);
  });
});

describe('diffs', () => {
  it('Given two requests, when compared, then every differing field is marked and the same ones are not', () => {
    const rows = diffRequests(
      sent(),
      sent({
        method: 'POST',
        headers: [
          { name: 'accept', value: 'text/plain' },
          { name: 'X-B', value: '2' },
        ],
        body: { schemaVersion: 1, mode: 'raw', language: 'text', text: 'x', allowComments: false },
        verifyTls: false,
      }),
    );
    const byField = Object.fromEntries(rows.map((r) => [r.field, r]));
    expect(byField['Method']).toMatchObject({ left: 'GET', right: 'POST', same: false });
    expect(byField['URL']?.same).toBe(true);
    expect(byField['Header accept']).toMatchObject({ left: 'application/json', right: 'text/plain', same: false });
    expect(byField['Header x-b']).toMatchObject({ left: '', right: '2', same: false });
    expect(byField['Body']?.same).toBe(false);
    expect(byField['Verify certificate']).toMatchObject({ left: 'true', right: 'false' });
    expect(diffRequests(sent(), sent()).every((r) => r.same)).toBe(true);
  });

  it('Given two responses or a missing one, when compared, then status, version, time, size and headers are listed', () => {
    const rows = diffResponses(response(), response({ statusCode: 404, statusMessage: 'Not Found', totalMs: 90 }));
    expect(rows.find((r) => r.field === 'Status')).toMatchObject({
      left: '200 OK',
      right: '404 Not Found',
      same: false,
    });
    expect(rows.find((r) => r.field === 'Time')).toMatchObject({ left: '30 ms', right: '90 ms' });
    const missing = diffResponses(undefined, response());
    expect(missing.find((r) => r.field === 'Status')).toMatchObject({ left: '', right: '200 OK', same: false });
    expect(diffResponses(undefined, undefined).every((r) => r.same)).toBe(true);
  });

  it('Given two texts, when compared line by line, then added, removed and unchanged lines come back in order', () => {
    expect(diffLines('a\nb\nc', 'a\nc\nd')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'removed', text: 'b' },
      { kind: 'same', text: 'c' },
      { kind: 'added', text: 'd' },
    ]);
    expect(diffLines('', 'x')).toEqual([{ kind: 'added', text: 'x' }]);
    expect(diffLines('x', '')).toEqual([{ kind: 'removed', text: 'x' }]);
    expect(diffLines('x', 'x')).toEqual([{ kind: 'same', text: 'x' }]);
  });

  it('Given a text with more lines than the limit, when compared, then there is no line diff', () => {
    const long = Array.from({ length: LINE_DIFF_LIMIT + 1 }, (_, i) => String(i)).join('\n');
    expect(diffLines(long, 'x')).toBeUndefined();
    expect(diffLines('x', long)).toBeUndefined();
  });
});

describe('history service on SQLite', () => {
  async function setup(
    now: () => Date = () => new Date('2026-11-29T12:00:00Z'),
  ): Promise<{ history: History; db: TestDatabase; add: (id: string) => void }> {
    const db = await createTestDatabase([...profileMigrations, ...requestMigrations]);
    for (const id of ['p1', 'p2']) {
      db.connection
        .prepare(
          "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, ?, 0, '2026-01-01T00:00:00.000Z')",
        )
        .run(id, id);
    }
    let n = 0;
    const history = new History({
      repository: new SqliteHistoryRepository(db.connection),
      clock: { now },
      ids: { next: () => `h${String((n += 1))}` },
    });
    return { history, db, add: () => undefined };
  }
  const here = { profileId: 'p1', workspaceId: 'w1' };
  const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

  it('Given a finished send, when recorded, then it is listed with its request, response and stored body', async () => {
    const { history, db } = await setup();
    history.record(here, sent(), done(), bytes('{"a":1}'));
    const [entry] = history.list(here, {});
    expect(entry).toMatchObject({ id: 'h1', protocol: 'http', outcome: 'completed', bodyStored: true });
    expect(entry?.request.url).toBe('https://api.test/items?page=1');
    expect(entry?.response?.statusCode).toBe(200);
    const opened = history.open('p1', 'h1');
    expect(new TextDecoder().decode(opened.body)).toBe('{"a":1}');
    db.dispose();
  });

  it('Given a failed and a cancelled send, when recorded, then they have no response and keep the message', async () => {
    const { history, db } = await setup();
    history.record(here, sent(), done({ outcome: 'failed', response: undefined, errorMessage: 'refused' }), undefined);
    history.record(here, sent(), done({ outcome: 'cancelled', response: undefined }), undefined);
    const entries = history.list(here, {});
    expect(entries.map((e) => [e.outcome, e.response, e.errorMessage, e.bodyStored])).toEqual([
      ['cancelled', undefined, undefined, false],
      ['failed', undefined, 'refused', false],
    ]);
    db.dispose();
  });

  it('Given save responses is off, when a send is recorded, then the request is kept without the response and body', async () => {
    const { history, db } = await setup();
    history.saveSettings('p1', { ...DEFAULT_HISTORY_SETTINGS, saveResponses: false });
    history.record(here, sent(), done(), bytes('secret'));
    const [entry] = history.list(here, {});
    expect(entry).toMatchObject({ outcome: 'completed', response: undefined, bodyStored: false });
    expect(history.open('p1', 'h1').body).toBeUndefined();
    db.dispose();
  });

  it('Given a body over the storage limit, when recorded, then the entry is kept without the body', async () => {
    const { history, db } = await setup();
    history.record(here, sent(), done(), new Uint8Array(1_000_001));
    expect(history.list(here, {})[0]?.bodyStored).toBe(false);
    db.dispose();
  });

  it('Given a maximum count, when more are recorded, then the oldest entries are pruned', async () => {
    let tick = 0;
    const { history, db } = await setup(() => new Date(Date.UTC(2026, 10, 29, 12, 0, (tick += 1))));
    history.saveSettings('p1', { saveResponses: true, maxEntries: 2, maxAgeDays: 30 });
    for (let i = 0; i < 3; i++) history.record(here, sent({ url: `https://h.test/${String(i)}` }), done(), undefined);
    expect(history.list(here, {}).map((e) => e.request.url)).toEqual(['https://h.test/2', 'https://h.test/1']);
    db.dispose();
  });

  it('Given new limits, when saved, then entries beyond them are pruned at once and invalid limits are refused', async () => {
    let tick = 0;
    const { history, db } = await setup(() => new Date(Date.UTC(2026, 10, 29, 12, 0, (tick += 1))));
    for (let i = 0; i < 3; i++) history.record(here, sent({ url: `https://h.test/${String(i)}` }), done(), undefined);
    history.saveSettings('p1', { saveResponses: true, maxEntries: 1, maxAgeDays: 30 });
    expect(history.list(here, {})).toHaveLength(1);
    expect(history.settings('p1')).toEqual({ saveResponses: true, maxEntries: 1, maxAgeDays: 30 });
    expect(() => history.saveSettings('p1', { saveResponses: true, maxEntries: 0, maxAgeDays: 30 })).toThrow(
      InvalidHistorySettingsError,
    );
    expect(history.settings('p2')).toEqual(DEFAULT_HISTORY_SETTINGS);
    db.dispose();
  });

  it('Given filters, when listed, then text, method, status class, protocol and date range narrow the list', async () => {
    let tick = 0;
    const { history, db } = await setup(() => new Date(Date.UTC(2026, 10, 20 + (tick += 1), 12)));
    history.record(here, sent({ url: 'https://one.test/Users' }), done(), undefined);
    history.record(
      here,
      sent({ method: 'POST', url: 'https://two.test/x' }),
      done({ response: response({ statusCode: 404, statusMessage: 'Not Found' }) }),
      undefined,
    );
    history.record(
      here,
      sent({ url: 'https://three.test/y' }),
      done({ outcome: 'failed', response: undefined, errorMessage: 'dns' }),
      undefined,
    );
    const urls = (filter: Parameters<History['list']>[1]): string[] =>
      history.list(here, filter).map((e) => e.request.url);
    expect(urls({ text: 'USERS' })).toEqual(['https://one.test/Users']);
    expect(urls({ method: 'POST' })).toEqual(['https://two.test/x']);
    expect(urls({ statusClass: '4xx' })).toEqual(['https://two.test/x']);
    expect(urls({ statusClass: '2xx' })).toEqual(['https://one.test/Users']);
    expect(urls({ statusClass: 'error' })).toEqual(['https://three.test/y']);
    expect(urls({ protocol: 'http' })).toHaveLength(3);
    expect(urls({ protocol: 'grpc' })).toEqual([]);
    expect(urls({ from: '2026-11-23T00:00:00Z', to: '2026-11-23T23:59:59Z' })).toEqual(['https://two.test/x']);
    expect(urls({ text: '' })).toHaveLength(3);
    db.dispose();
  });

  it('Given more entries than a page, when the next page is asked, then it continues where the first stopped', async () => {
    let tick = 0;
    const { history, db } = await setup(() => new Date(Date.UTC(2026, 10, 29, 12, 0, (tick += 1))));
    history.saveSettings('p1', { saveResponses: true, maxEntries: 500, maxAgeDays: 30 });
    for (let i = 0; i < 101; i++) history.record(here, sent({ url: `https://h.test/${String(i)}` }), done(), undefined);
    expect(history.list(here, {})).toHaveLength(100);
    expect(history.list(here, {}, 1).map((e) => e.request.url)).toEqual(['https://h.test/0']);
    db.dispose();
  });

  it('Given two profiles and two workspaces, when each lists, then each sees only its own entries', async () => {
    const { history, db } = await setup();
    history.record(here, sent({ url: 'https://mine.test' }), done(), undefined);
    history.record(
      { profileId: 'p1', workspaceId: 'w2' },
      sent({ url: 'https://other-workspace.test' }),
      done(),
      undefined,
    );
    history.record(
      { profileId: 'p2', workspaceId: 'w1' },
      sent({ url: 'https://other-profile.test' }),
      done(),
      undefined,
    );
    expect(history.list(here, {}).map((e) => e.request.url)).toEqual(['https://mine.test']);
    expect(history.list({ profileId: 'p2', workspaceId: 'w1' }, {}).map((e) => e.request.url)).toEqual([
      'https://other-profile.test',
    ]);
    expect(() => history.open('p1', 'h3')).toThrow(HistoryEntryNotFoundError);
    db.dispose();
  });

  it('Given selected entries, when deleted, then only those go; Clear all empties the workspace and keeps the others', async () => {
    const { history, db } = await setup();
    history.record(here, sent({ url: 'https://a.test' }), done(), undefined);
    history.record(here, sent({ url: 'https://b.test' }), done(), undefined);
    history.record({ profileId: 'p1', workspaceId: 'w2' }, sent({ url: 'https://c.test' }), done(), undefined);
    expect(history.remove('p1', ['h1', 'h-missing'])).toBe(1);
    expect(history.remove('p2', ['h2'])).toBe(0);
    expect(history.clear(here)).toBe(1);
    expect(history.list(here, {})).toEqual([]);
    expect(history.list({ profileId: 'p1', workspaceId: 'w2' }, {})).toHaveLength(1);
    db.dispose();
  });

  it('Given a profile that is deleted, when its history is looked up, then it is gone with it', async () => {
    const { history, db } = await setup();
    history.record(here, sent(), done(), bytes('x'));
    db.connection.prepare('DELETE FROM profile WHERE id = ?').run('p1');
    expect(history.list(here, {})).toEqual([]);
    db.dispose();
  });

  it('Given two entries, when compared, then the request, the response and the stored bodies are diffed', async () => {
    const { history, db } = await setup();
    history.record(here, sent(), done(), bytes('one\ntwo'));
    history.record(
      here,
      sent({ method: 'PUT' }),
      done({ response: response({ statusCode: 201, statusMessage: 'Created' }) }),
      bytes('one\nthree'),
    );
    const comparison = history.compare('p1', 'h1', 'h2');
    expect(comparison.request.find((r) => r.field === 'Method')).toMatchObject({ left: 'GET', right: 'PUT' });
    expect(comparison.response.find((r) => r.field === 'Status')?.same).toBe(false);
    expect(comparison.body).toEqual([
      { kind: 'same', text: 'one' },
      { kind: 'removed', text: 'two' },
      { kind: 'added', text: 'three' },
    ]);
    expect(comparison.left.id).toBe('h1');
    expect(comparison.right.id).toBe('h2');
    db.dispose();
  });

  it('Given an entry without a stored body, when compared, then there is no body diff', async () => {
    const { history, db } = await setup();
    history.record(here, sent(), done(), bytes('x'));
    history.record(here, sent(), done(), undefined);
    expect(history.compare('p1', 'h1', 'h2').body).toBeUndefined();
    db.dispose();
  });

  describe('comparing with the previous response', () => {
    const request = { method: 'GET', url: 'https://api.test/items?page=1' };
    const ticking = (): (() => Date) => {
      let minute = 0;
      return () => new Date(Date.UTC(2026, 10, 29, 10, (minute += 1)));
    };
    const withDate = (value: string): HistoryResponse =>
      response({
        headers: [
          { name: 'Date', value },
          { name: 'X-Version', value: '1' },
        ],
      });

    it('Given a request sent twice with its responses saved, when compared, then the previous is on the left and the current on the right', async () => {
      const { history, db } = await setup(ticking());
      history.record(here, sent(), done({ response: withDate('Mon') }), bytes('{"a":1,"b":2}'));
      history.record(here, sent(), done({ response: withDate('Tue') }), bytes('{"b":3,"a":1}'));
      const result = history.comparePrevious(here, request);
      expect(result.found).toBe(true);
      if (!result.found) return;
      expect([result.left.id, result.right.id]).toEqual(['h1', 'h2']);
      expect(result.summary).toMatchObject({ removedLines: 1, addedLines: 1, statusChanged: false });
      expect(result.response.map((row) => row.field)).not.toContain('Response header date');
      db.dispose();
    });

    it('Given the option to include volatile headers, when compared, then Date is a difference', async () => {
      const { history, db } = await setup(ticking());
      history.record(here, sent(), done({ response: withDate('Mon') }), bytes('x'));
      history.record(here, sent(), done({ response: withDate('Tue') }), bytes('x'));
      const result = history.comparePrevious(here, request, { includeVolatile: true });
      expect(result.found && result.response.find((row) => row.field === 'Response header date')?.same).toBe(false);
      db.dispose();
    });

    it('Given three sends, when compared, then the two latest are used and other requests and failed sends are skipped', async () => {
      const { history, db } = await setup(ticking());
      history.record(here, sent(), done(), bytes('old'));
      history.record(here, sent({ url: 'https://api.test/other' }), done(), bytes('other'));
      history.record(here, sent(), done(), bytes('middle'));
      history.record(here, sent(), done({ outcome: 'failed', response: undefined }), undefined);
      history.record(here, sent(), done(), bytes('new'));
      const result = history.comparePrevious(here, request);
      expect(result.found && [result.left.id, result.right.id]).toEqual(['h3', 'h5']);
      db.dispose();
    });

    it('Given only one response or none, when compared, then there is no previous', async () => {
      const { history, db } = await setup(ticking());
      expect(history.comparePrevious(here, request)).toEqual({ found: false, reason: 'no-previous' });
      history.record(here, sent(), done(), bytes('x'));
      expect(history.comparePrevious(here, request)).toEqual({ found: false, reason: 'no-previous' });
      db.dispose();
    });

    it('Given responses that were not kept because history saving was off, when compared, then there is no previous', async () => {
      const { history, db } = await setup(ticking());
      history.saveSettings('p1', { ...DEFAULT_HISTORY_SETTINGS, saveResponses: false });
      history.record(here, sent(), done(), bytes('x'));
      history.record(here, sent(), done(), bytes('y'));
      expect(history.comparePrevious(here, request)).toEqual({ found: false, reason: 'no-previous' });
      db.dispose();
    });

    it('Given a previous response without a stored body, when compared, then the reason says the body was not stored', async () => {
      const { history, db } = await setup(ticking());
      history.record(here, sent(), done(), undefined);
      history.record(here, sent(), done(), bytes('y'));
      expect(history.comparePrevious(here, request)).toEqual({ found: false, reason: 'body-not-stored' });
      db.dispose();
    });
  });
});
