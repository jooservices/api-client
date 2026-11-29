import { describe, expect, it } from 'vitest';
import {
  BoundedBuffer,
  ConsoleService,
  PREVIEW_LIMIT_BYTES,
  entryOf,
  levelOf,
  maskBody,
  maskEntry,
  maskHeaders,
  maskUrl,
  previewOf,
  rawRequestOf,
  type ConsoleEntry,
  type ResultRecord,
  type SentRecord,
} from './index.js';

const AT = new Date('2026-11-28T10:00:00Z');
const text = (value: string): Uint8Array => new TextEncoder().encode(value);

const sent = (overrides: Partial<SentRecord> = {}): SentRecord => ({
  method: 'POST',
  url: 'https://api.test/items?page=1',
  headers: [
    { name: 'Content-Type', value: 'application/json' },
    { name: 'Authorization', value: 'Bearer top-secret-value' },
  ],
  body: text('{"name":"a","password":"p4ss-word"}'),
  ...overrides,
});

const done = (overrides: Partial<ResultRecord> = {}): ResultRecord => ({
  outcome: 'completed',
  response: {
    statusCode: 201,
    statusMessage: 'Created',
    httpVersion: '1.1',
    headers: [
      { name: 'Content-Type', value: 'application/json' },
      { name: 'Set-Cookie', value: 'session=abc; HttpOnly' },
    ],
    sizeBytes: 11,
    totalMs: 42,
    network: { remoteAddress: '10.0.0.1:443', tlsProtocol: 'TLSv1.3' },
  },
  ...overrides,
});

describe('bounded buffer', () => {
  it('Given a buffer over its capacity, when items are added, then the oldest are dropped and counted', () => {
    const buffer = new BoundedBuffer<number>(3);
    for (const n of [1, 2, 3, 4, 5]) buffer.add(n);
    expect(buffer.all()).toEqual([3, 4, 5]);
    expect(buffer.dropped).toBe(2);
  });

  it('Given a buffer with drops, when cleared, then it is empty and the counter is reset', () => {
    const buffer = new BoundedBuffer<number>(1);
    buffer.add(1);
    buffer.add(2);
    buffer.clear();
    expect(buffer.all()).toEqual([]);
    expect(buffer.dropped).toBe(0);
  });
});

describe('level of a request', () => {
  it.each([
    ['completed', 200, 'info'],
    ['completed', 302, 'info'],
    ['completed', 404, 'warn'],
    ['completed', 503, 'error'],
    ['completed', undefined, 'info'],
    ['failed', undefined, 'error'],
    ['cancelled', undefined, 'warn'],
  ] as const)(
    'Given the outcome %s with status %s, when the level is chosen, then it is %s',
    (outcome, status, level) => {
      expect(levelOf(outcome, status)).toBe(level);
    },
  );
});

describe('body preview', () => {
  it('Given text, when previewed, then it is kept; no body gives nothing', () => {
    expect(previewOf(text('hello'))).toEqual({ text: 'hello', sizeBytes: 5, omitted: 'none' });
    expect(previewOf(undefined)).toBeUndefined();
  });

  it('Given bytes that are not text, when previewed, then only the size is kept and it is marked binary', () => {
    expect(previewOf(new Uint8Array([0xff, 0xfe, 0x00]))).toEqual({ text: '', sizeBytes: 3, omitted: 'binary' });
  });

  it('Given a body that was not read or is too large, when previewed, then only the size is kept and it is marked large', () => {
    expect(previewOf(undefined, 5000)).toEqual({ text: '', sizeBytes: 5000, omitted: 'large' });
    expect(previewOf(new Uint8Array(1), PREVIEW_LIMIT_BYTES + 1)).toMatchObject({ omitted: 'large' });
  });
});

describe('masking', () => {
  it('Given headers, when masked, then the values of secret headers are replaced and others stay', () => {
    expect(
      maskHeaders([
        { name: 'Authorization', value: 'Bearer x' },
        { name: 'Accept', value: '*/*' },
      ]),
    ).toEqual([
      { name: 'Authorization', value: '***' },
      { name: 'Accept', value: '*/*' },
    ]);
  });

  it('Given an address with a password or secret parameters, when masked, then those values are replaced', () => {
    expect(maskUrl('https://api.test/x?page=1&api_key=abc&token=def')).toBe(
      'https://api.test/x?page=1&api_key=***&token=***',
    );
    expect(maskUrl('https://user:pw@api.test/x')).toBe('https://user:***@api.test/x');
  });

  it('Given an address without secrets or one that is not a URL, when masked, then it is returned unchanged', () => {
    expect(maskUrl('https://api.test/x?page=1')).toBe('https://api.test/x?page=1');
    expect(maskUrl('not a url')).toBe('not a url');
  });

  it('Given JSON and form bodies, when masked, then secret fields are replaced; invalid JSON and other bodies stay', () => {
    const json = {
      text: '{"user":"a","password":"p4ss-word","n":{"token":"t0k3n"}}',
      sizeBytes: 1,
      omitted: 'none',
    } as const;
    const masked = maskBody(json, [{ name: 'content-type', value: 'application/json; charset=utf-8' }]);
    expect(JSON.parse(masked?.text ?? '')).toEqual({ user: 'a', password: '***', n: { token: '***' } });
    const form = { text: 'a=1&client_secret=zzz', sizeBytes: 1, omitted: 'none' } as const;
    expect(maskBody(form, [{ name: 'Content-Type', value: 'application/x-www-form-urlencoded' }])?.text).toBe(
      'a=1&client_secret=***',
    );
    const broken = { text: '{oops', sizeBytes: 1, omitted: 'none' } as const;
    expect(maskBody(broken, [{ name: 'Content-Type', value: 'application/json' }])?.text).toBe('{oops');
    const plain = { text: 'password=1', sizeBytes: 1, omitted: 'none' } as const;
    expect(maskBody(plain, [])).toBe(plain);
  });

  it('Given JSON and form bodies without secrets, when masked, then their text is not changed at all', () => {
    const json = { text: '{"a":1,"b":[1,2]}', sizeBytes: 1, omitted: 'none' } as const;
    expect(maskBody(json, [{ name: 'Content-Type', value: 'application/json' }])?.text).toBe(json.text);
    const form = { text: 'a=1&b=%20x', sizeBytes: 1, omitted: 'none' } as const;
    expect(maskBody(form, [{ name: 'Content-Type', value: 'application/x-www-form-urlencoded' }])?.text).toBe(
      form.text,
    );
  });

  it('Given no body or an omitted body, when masked, then it is returned as it is', () => {
    expect(maskBody(undefined, [])).toBeUndefined();
    const omitted = { text: '', sizeBytes: 9, omitted: 'binary' } as const;
    expect(maskBody(omitted, [{ name: 'Content-Type', value: 'application/json' }])).toBe(omitted);
  });
});

describe('console entry', () => {
  it('Given a completed request, when the entry is made, then it has the status, level, timing and both sides', () => {
    const entry = entryOf('e1', AT, sent(), done(), text('{"id":1}'));
    expect(entry).toMatchObject({
      id: 'e1',
      at: '2026-11-28T10:00:00.000Z',
      level: 'info',
      method: 'POST',
      statusCode: 201,
      totalMs: 42,
      network: { remoteAddress: '10.0.0.1:443', httpVersion: '1.1' },
    });
    expect(entry.requestBody?.text).toContain('"name"');
    expect(entry.responseBody?.text).toBe('{"id":1}');
  });

  it('Given a request that failed before any response, when the entry is made, then it is an error with the message and no response', () => {
    const entry = entryOf(
      'e2',
      AT,
      sent({ body: undefined }),
      { outcome: 'failed', errorMessage: 'getaddrinfo ENOTFOUND' },
      undefined,
    );
    expect(entry).toMatchObject({ level: 'error', errorMessage: 'getaddrinfo ENOTFOUND', responseHeaders: [] });
    expect(entry.responseBody).toBeUndefined();
    expect(entry.requestBody).toBeUndefined();
  });
});

describe('console service', () => {
  const service = (): ConsoleService => {
    const console_ = new ConsoleService();
    console_.record(entryOf('e1', AT, sent(), done(), text('{"token":"abc"}')));
    return console_;
  };

  it('Given a request with a secret header, when listed, then the value is masked everywhere it appears', () => {
    const { views } = service().list();
    const view = views[0];
    expect(view?.masked).toBe(true);
    expect(view?.entry.requestHeaders).toContainEqual({ name: 'Authorization', value: '***' });
    expect(view?.entry.responseHeaders).toContainEqual({ name: 'Set-Cookie', value: '***' });
    expect(view?.rawRequest).toContain('Authorization: ***');
    expect(view?.rawRequest).not.toContain('top-secret-value');
    expect(view?.rawRequest).not.toContain('p4ss-word');
    expect(view?.entry.responseBody?.text).not.toContain('abc');
  });

  it('Given the same request, when the raw values are asked for, then they are shown unmasked', () => {
    const raw = service().raw('e1');
    expect(raw?.masked).toBe(false);
    expect(raw?.rawRequest).toContain('Authorization: Bearer top-secret-value');
    expect(raw?.entry.requestBody?.text).toContain('p4ss-word');
  });

  it('Given an unknown id, when the raw values are asked for, then nothing is returned', () => {
    expect(service().raw('nope')).toBeUndefined();
  });

  it('Given more requests than the buffer holds, when listed, then the oldest are gone and counted; clearing empties it', () => {
    const small = new ConsoleService(new BoundedBuffer(2));
    for (const id of ['a', 'b', 'c']) small.record(entryOf(id, AT, sent(), done(), undefined));
    expect(small.list().views.map((v) => v.entry.id)).toEqual(['b', 'c']);
    expect(small.list().dropped).toBe(1);
    small.clear();
    expect(small.list()).toEqual({ views: [], dropped: 0 });
  });
});

describe('raw request', () => {
  const entry = (overrides: Partial<ConsoleEntry>): ConsoleEntry => ({
    ...entryOf('e', AT, sent(), done(), undefined),
    ...overrides,
  });

  it('Given a request, when the raw message is made, then it has the request line, Host, headers, an empty line and the body', () => {
    const raw = rawRequestOf(entry({}));
    expect(raw.startsWith('POST /items?page=1 HTTP/1.1\nHost: api.test\nContent-Type: application/json\n')).toBe(true);
    expect(raw).toContain('\n\n{"name":"a"');
  });

  it('Given a request that already has a Host header, when the raw message is made, then Host is not repeated', () => {
    const raw = rawRequestOf(entry({ requestHeaders: [{ name: 'host', value: 'other.test' }] }));
    expect(raw.match(/host:/gi)).toHaveLength(1);
  });

  it('Given an address that is not a URL, when the raw message is made, then it is used as the target and no Host is added', () => {
    expect(rawRequestOf(entry({ url: 'not a url', requestHeaders: [] }))).toBe(
      'POST not a url HTTP/1.1\n\n{"name":"a","password":"p4ss-word"}',
    );
  });

  it('Given a binary or missing body, when the raw message is made, then the note or nothing follows the empty line', () => {
    expect(
      rawRequestOf(entry({ requestBody: { text: '', sizeBytes: 9, omitted: 'binary' }, requestHeaders: [] })),
    ).toContain('[binary body, 9 bytes]');
    expect(rawRequestOf(entry({ requestBody: undefined, requestHeaders: [] })).endsWith('\n\n')).toBe(true);
  });

  it('Given a masked entry, when the raw message is made, then it shows the masked values', () => {
    expect(rawRequestOf(maskEntry(entry({})))).toContain('Authorization: ***');
  });
});
