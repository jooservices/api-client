import { describe, expect, it } from 'vitest';
import {
  BLANK_FIELD,
  BODY_MODES,
  BODY_SCHEMA_VERSION,
  BodyError,
  CALCULATED,
  NO_BODY,
  RAW_LANGUAGES,
  VALIDATION_LIMIT,
  beautifyBody,
  bodyHeaderInfo,
  bodyProblem,
  emptyBody,
  encodeForm,
  generatedHeaders,
  newHttpRequest,
  resolveHeaders,
  serializeBody,
  updateRequestDraft,
  validationSkipped,
  withBodyMode,
  type Body,
  type BodyIo,
  type FormField,
  type Param,
} from './index.js';

const row = (key: string, value: string, enabled = true): Param => ({ enabled, key, value, description: '' });
const field = (patch: Partial<FormField>): FormField => ({ ...BLANK_FIELD, key: 'k', ...patch });
const raw = (
  text: string,
  language: 'text' | 'javascript' | 'json' | 'html' | 'xml' = 'text',
  allowComments = false,
): Body => ({
  schemaVersion: BODY_SCHEMA_VERSION,
  mode: 'raw',
  language,
  text,
  allowComments,
});
const decode = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

const io = (files: Readonly<Record<string, string>> = {}): BodyIo => ({
  readFile: (path) => {
    const content = files[path];
    if (content === undefined) return Promise.reject(new Error(`No file ${path}`));
    return Promise.resolve(new TextEncoder().encode(content));
  },
  boundary: () => 'BOUNDARY',
});

describe('body modes', () => {
  it('Given a new request, when its body is read, then it is none with the current schema version', () => {
    expect(newHttpRequest().body).toEqual({ schemaVersion: BODY_SCHEMA_VERSION, mode: 'none' });
    expect(BODY_SCHEMA_VERSION).toBe(1);
  });

  it('Given every mode, when an empty body is made, then it has that mode and is empty', () => {
    expect(BODY_MODES.map((item) => item.mode)).toEqual(['none', 'formData', 'urlEncoded', 'raw', 'binary', 'graphql']);
    expect(BODY_MODES.map((item) => item.label)).toEqual([
      'none',
      'form-data',
      'x-www-form-urlencoded',
      'raw',
      'binary',
      'GraphQL',
    ]);
    expect(BODY_MODES.map((item) => emptyBody(item.mode).mode)).toEqual(BODY_MODES.map((item) => item.mode));
    expect(emptyBody('raw')).toMatchObject({ language: 'text', text: '', allowComments: false });
    expect(emptyBody('graphql')).toMatchObject({ query: '', variables: '' });
    expect(emptyBody('binary')).toMatchObject({ path: '' });
    expect(emptyBody('formData')).toMatchObject({ fields: [] });
    expect(emptyBody('urlEncoded')).toMatchObject({ rows: [] });
    expect(emptyBody('none')).toBe(NO_BODY);
    expect(RAW_LANGUAGES.map((item) => item.label)).toEqual(['Text', 'JavaScript', 'JSON', 'HTML', 'XML']);
  });

  it('Given a body, when the same mode is chosen it is kept and when another is chosen it starts empty', () => {
    const body = raw('keep');
    expect(withBodyMode(body, 'raw')).toBe(body);
    expect(withBodyMode(body, 'binary')).toEqual(emptyBody('binary'));
  });

  it('Given a body change, when the draft is updated, then the request has the new body', () => {
    const request = updateRequestDraft(newHttpRequest(), { kind: 'body', body: raw('x') });
    expect(request.body).toEqual(raw('x'));
  });
});

describe('form encoding', () => {
  it('Given rows, when encoded, then names and values are percent-encoded, spaces are plus signs and disabled or unnamed rows are left out', () => {
    expect(encodeForm([row('a b', 'c&d=é'), row('off', 'x', false), row('', 'no key'), row('z', '')])).toBe(
      'a+b=c%26d%3D%C3%A9&z=',
    );
  });
});

describe('what the Headers tab shows for a body', () => {
  it('Given each mode, when the header info is asked, then the content type and the length are as the mode sets them', () => {
    expect(bodyHeaderInfo(NO_BODY)).toBeUndefined();
    expect(bodyHeaderInfo({ ...emptyBody('formData') })).toEqual({
      contentType: `multipart/form-data; boundary=${CALCULATED}`,
    });
    expect(bodyHeaderInfo({ ...emptyBody('binary') })).toEqual({});
    expect(bodyHeaderInfo({ schemaVersion: 1, mode: 'urlEncoded', rows: [row('a', 'é')] })).toEqual({
      contentType: 'application/x-www-form-urlencoded',
      length: 'a=%C3%A9'.length,
    });
    expect(bodyHeaderInfo(raw('héllo', 'json'))).toEqual({ contentType: 'application/json', length: 6 });
    expect(bodyHeaderInfo({ schemaVersion: 1, mode: 'graphql', query: '{ a }', variables: '' })).toEqual({
      contentType: 'application/json',
      length: '{"query":"{ a }"}'.length,
    });
  });

  it.each([
    ['text', 'text/plain'],
    ['javascript', 'application/javascript'],
    ['json', 'application/json'],
    ['html', 'text/html'],
    ['xml', 'application/xml'],
  ] as const)('Given raw %s, when the header info is asked, then the content type is %s', (language, type) => {
    expect(bodyHeaderInfo(raw('', language))?.contentType).toBe(type);
  });

  it('Given a body, when the headers are resolved, then Content-Type and Content-Length are generated; a multipart length is calculated', () => {
    const request = { ...newHttpRequest(), body: raw('abc', 'json') };
    const sent = resolveHeaders(request, {
      url: 'https://x.test',
      token: 't',
      body: bodyHeaderInfo(request.body),
    }).sent;
    expect(sent).toContainEqual({ name: 'Content-Type', value: 'application/json' });
    expect(sent).toContainEqual({ name: 'Content-Length', value: '3' });
    const multipart = generatedHeaders({
      url: 'https://x.test',
      token: 't',
      body: bodyHeaderInfo(emptyBody('formData')),
    });
    expect(multipart.find((header) => header.name === 'Content-Length')?.value).toBe(CALCULATED);
  });

  it('Given a Content-Type written by the user, when the headers are resolved, then it wins over the one of the body', () => {
    const request = {
      ...newHttpRequest(),
      body: raw('{}', 'json'),
      headers: [row('content-type', 'application/vnd.api+json')],
    };
    const { entries } = resolveHeaders(request, {
      url: 'https://x.test',
      token: 't',
      body: bodyHeaderInfo(request.body),
    });
    expect(entries.find((entry) => entry.origin === 'body' && entry.name === 'Content-Type')?.status).toBe(
      'overridden',
    );
  });
});

describe('serializing a body', () => {
  it('Given no body, when serialized, then nothing is sent', async () => {
    expect(await serializeBody(NO_BODY, io())).toBeUndefined();
  });

  it('Given urlencoded rows, when serialized, then the values are encoded and the content type is set', async () => {
    const result = await serializeBody(
      { schemaVersion: 1, mode: 'urlEncoded', rows: [row('q', 'a b'), row('n', '1')] },
      io(),
    );
    expect(decode(result?.bytes)).toBe('q=a+b&n=1');
    expect(result?.contentType).toBe('application/x-www-form-urlencoded');
  });

  it('Given raw text, when serialized, then the bytes are the UTF-8 text and the content type follows the language', async () => {
    const result = await serializeBody(raw('{"é":1}', 'json'), io());
    expect(result?.bytes).toEqual(new TextEncoder().encode('{"é":1}'));
    expect(result?.contentType).toBe('application/json');
  });

  it('Given form-data with a text row, a row with a content type and files, when serialized, then it is multipart with the boundary in the content type', async () => {
    const body: Body = {
      schemaVersion: 1,
      mode: 'formData',
      fields: [
        field({ key: 'title', value: 'Hello "world"' }),
        field({ key: 'meta', value: '{"a":1}', contentType: 'application/json' }),
        field({ key: 'doc', kind: 'file', files: ['/tmp/a.txt', 'C:\\data\\b.bin'], contentType: '' }),
        field({ key: 'typed', kind: 'file', files: ['/tmp/a.txt'], contentType: 'text/plain' }),
        field({ key: 'off', value: 'x', enabled: false }),
        field({ key: '', value: 'no key' }),
        field({ key: 'empty', kind: 'file', files: [] }),
      ],
    };
    const result = await serializeBody(body, io({ '/tmp/a.txt': 'AAA', 'C:\\data\\b.bin': 'BBB' }));
    expect(result?.contentType).toBe('multipart/form-data; boundary=BOUNDARY');
    expect(decode(result?.bytes)).toBe(
      [
        '--BOUNDARY',
        'Content-Disposition: form-data; name="title"',
        '',
        'Hello "world"',
        '--BOUNDARY',
        'Content-Disposition: form-data; name="meta"',
        'Content-Type: application/json',
        '',
        '{"a":1}',
        '--BOUNDARY',
        'Content-Disposition: form-data; name="doc"; filename="a.txt"',
        'Content-Type: application/octet-stream',
        '',
        'AAA',
        '--BOUNDARY',
        'Content-Disposition: form-data; name="doc"; filename="b.bin"',
        'Content-Type: application/octet-stream',
        '',
        'BBB',
        '--BOUNDARY',
        'Content-Disposition: form-data; name="typed"; filename="a.txt"',
        'Content-Type: text/plain',
        '',
        'AAA',
        '--BOUNDARY--',
        '',
      ].join('\r\n'),
    );
  });

  it('Given names with quotes and line breaks, when serialized, then they are escaped in the header of the part', async () => {
    const body: Body = { schemaVersion: 1, mode: 'formData', fields: [field({ key: 'a"b\r\nc', value: '1' })] };
    expect(decode((await serializeBody(body, io()))?.bytes)).toContain('name="a%22b%0D%0Ac"');
  });

  it('Given form-data without rows, when serialized, then only the closing boundary is sent', async () => {
    expect(decode((await serializeBody(emptyBody('formData'), io()))?.bytes)).toBe('--BOUNDARY--\r\n');
  });

  it('Given a file that cannot be read, when serialized, then the error is passed on', async () => {
    const body: Body = { schemaVersion: 1, mode: 'formData', fields: [field({ kind: 'file', files: ['/missing'] })] };
    await expect(serializeBody(body, io())).rejects.toThrow('No file /missing');
  });

  it('Given binary with a file, when serialized, then the exact bytes are sent without a content type; without a file nothing is sent', async () => {
    const result = await serializeBody(
      { schemaVersion: 1, mode: 'binary', path: '/tmp/a.txt' },
      io({ '/tmp/a.txt': 'RAW' }),
    );
    expect(decode(result?.bytes)).toBe('RAW');
    expect(result?.contentType).toBeUndefined();
    expect(await serializeBody(emptyBody('binary'), io())).toBeUndefined();
  });

  it('Given GraphQL, when serialized, then it is JSON with the query and the variables; comments in the variables are allowed', async () => {
    const withVariables = await serializeBody(
      {
        schemaVersion: 1,
        mode: 'graphql',
        query: 'query($id: ID!) { user(id: $id) { name } }',
        variables: '{"id": "1" /* the id */}',
      },
      io(),
    );
    expect(JSON.parse(decode(withVariables?.bytes))).toEqual({
      query: 'query($id: ID!) { user(id: $id) { name } }',
      variables: { id: '1' },
    });
    expect(withVariables?.contentType).toBe('application/json');
    const without = await serializeBody({ schemaVersion: 1, mode: 'graphql', query: '{ a }', variables: '  ' }, io());
    expect(decode(without?.bytes)).toBe('{"query":"{ a }"}');
  });

  it('Given GraphQL variables that are not JSON, when serialized, then it fails with a BodyError', async () => {
    const body: Body = { schemaVersion: 1, mode: 'graphql', query: '{ a }', variables: '{oops' };
    await expect(serializeBody(body, io())).rejects.toThrow(BodyError);
    await expect(serializeBody(body, io())).rejects.toThrow('The GraphQL variables are not valid JSON.');
  });
});

describe('body problems', () => {
  it('Given raw JSON, when it is invalid, then the problem is reported; comments depend on the setting', () => {
    expect(bodyProblem(raw('{"a":', 'json'))).toMatchObject({ message: 'The JSON ends before it is complete.' });
    expect(bodyProblem(raw('{"a":1}', 'json'))).toBeUndefined();
    expect(bodyProblem(raw('{} // c', 'json'))).toMatchObject({ message: 'Comments are not allowed in JSON.' });
    expect(bodyProblem(raw('{} // c', 'json', true))).toBeUndefined();
  });

  it('Given text that is not JSON by language, when checked, then there is no problem', () => {
    expect(bodyProblem(raw('{oops', 'text'))).toBeUndefined();
    expect(bodyProblem(NO_BODY)).toBeUndefined();
  });

  it('Given GraphQL variables, when they are invalid, then the problem is reported; empty variables are fine', () => {
    expect(bodyProblem({ schemaVersion: 1, mode: 'graphql', query: '', variables: '{' })).toBeDefined();
    expect(bodyProblem({ schemaVersion: 1, mode: 'graphql', query: '', variables: ' ' })).toBeUndefined();
    expect(bodyProblem({ schemaVersion: 1, mode: 'graphql', query: '', variables: '{"a":1} // c' })).toBeUndefined();
  });
});

describe('beautifying a body', () => {
  it('Given raw JSON, when beautified, then the text is indented; invalid JSON and other bodies are returned unchanged', () => {
    expect(beautifyBody(raw('{"a":[1]}', 'json'))).toMatchObject({ text: '{\n  "a": [\n    1\n  ]\n}' });
    const invalid = raw('{"a":', 'json');
    expect(beautifyBody(invalid)).toBe(invalid);
    const other = raw('{"a":1}', 'xml');
    expect(beautifyBody(other)).toBe(other);
    expect(beautifyBody(NO_BODY)).toBe(NO_BODY);
  });
});

describe('big JSON bodies', () => {
  it('Given JSON longer than the limit, when checked, then validation is skipped and no problem is reported', () => {
    const big = raw(`{"a":${'1'.repeat(VALIDATION_LIMIT)}`, 'json');
    expect(validationSkipped(big)).toBe(true);
    expect(bodyProblem(big)).toBeUndefined();
  });

  it('Given JSON at the limit, a long text of another language and other bodies, when checked, then validation is not skipped', () => {
    expect(validationSkipped(raw('x'.repeat(VALIDATION_LIMIT), 'json'))).toBe(false);
    expect(validationSkipped(raw('x'.repeat(VALIDATION_LIMIT + 1), 'xml'))).toBe(false);
    expect(validationSkipped(NO_BODY)).toBe(false);
  });
});
