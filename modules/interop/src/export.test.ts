import {
  BLANK_FIELD,
  BODY_SCHEMA_VERSION,
  BodyError,
  NO_BODY,
  newHttpRequest,
  settingsOf,
  withBody,
  withGeneratedHeader,
  withHeaders,
  withMethod,
  withSetting,
  withUrl,
  withVerifyTls,
  type Body,
  type HttpRequest,
  type Param,
} from '@api-client/requests';
import { describe, expect, it } from 'vitest';
import { exportCurl } from './curl/export.js';
import { importCurl } from './curl/import.js';

const row = (key: string, value: string, enabled = true): Param => ({ enabled, key, value, description: '' });

function build(
  url: string,
  options: { method?: string; headers?: Param[]; body?: Body; follow?: boolean } = {},
): HttpRequest {
  let request = withUrl(newHttpRequest(), url);
  request = withMethod(request, options.method ?? 'GET');
  request = withHeaders(request, options.headers ?? []);
  request = withBody(request, options.body ?? NO_BODY);
  return withSetting(request, 'followRedirects', options.follow ?? false);
}

const raw = (text: string, language: 'text' | 'json' | 'xml' = 'text'): Body => ({
  schemaVersion: BODY_SCHEMA_VERSION,
  mode: 'raw',
  language,
  text,
  allowComments: false,
});

function roundTrip(request: HttpRequest): HttpRequest {
  const result = importCurl(exportCurl(request));
  if (!result.ok) throw new Error(result.message);
  expect(result.unsupported).toEqual([]);
  return result.request;
}

describe('exportCurl', () => {
  it('writes a plain GET on one line', () => {
    expect(exportCurl(build('https://a.test/x?y=1'))).toBe(`curl 'https://a.test/x?y=1'`);
  });

  it('writes one option to a line and names the method cURL would not choose', () => {
    expect(exportCurl(build('https://a.test', { method: 'DELETE', headers: [row('X-A', '1')] }))).toBe(
      `curl 'https://a.test' \\\n  -X 'DELETE' \\\n  -H 'X-A: 1'`,
    );
  });

  it('leaves out -X for POST with a body and names GET with a body', () => {
    expect(exportCurl(build('https://a.test', { method: 'POST', body: raw('x') }))).not.toContain('-X');
    expect(exportCurl(build('https://a.test', { method: 'GET', body: raw('x') }))).toContain(`-X 'GET'`);
    expect(exportCurl(build('https://a.test', { method: 'POST' }))).toContain(`-X 'POST'`);
  });

  it('writes -L when redirects are followed and -k when the certificate is not checked', () => {
    const request = withVerifyTls(build('https://a.test', { follow: true }), false);
    expect(exportCurl(request)).toBe(`curl 'https://a.test' \\\n  -L \\\n  -k`);
  });

  it('writes only the headers that are sent', () => {
    const request = build('https://a.test', {
      headers: [row('X-A', '1'), row('X-Off', '2', false), row('', 'no key')],
    });
    expect(exportCurl(request)).toBe(`curl 'https://a.test' \\\n  -H 'X-A: 1'`);
  });

  it('quotes a single quote the Bash way', () => {
    expect(exportCurl(build('https://a.test', { method: 'POST', body: raw(`it's`) }))).toContain(
      `--data-raw 'it'\\''s'`,
    );
  });

  it('writes the URL that is sent: path variables replaced and the URL encoded', () => {
    expect(exportCurl(build('https://a.test/a b'))).toBe(`curl 'https://a.test/a%20b'`);
  });

  it('adds the Content-Type the body sets, unless a header names one or it was switched off', () => {
    const json = raw('{}', 'json');
    expect(exportCurl(build('https://a.test', { method: 'POST', body: json }))).toContain(
      `-H 'Content-Type: application/json'`,
    );
    const named = build('https://a.test', { method: 'POST', body: json, headers: [row('content-type', 'text/x')] });
    expect(exportCurl(named)).not.toContain('application/json');
    const off = withGeneratedHeader(build('https://a.test', { method: 'POST', body: json }), 'Content-Type', true);
    expect(exportCurl(off)).not.toContain('Content-Type');
    const disabledRow = build('https://a.test', {
      method: 'POST',
      body: json,
      headers: [row('Content-Type', 'text/x', false)],
    });
    expect(exportCurl(disabledRow)).toContain(`-H 'Content-Type: application/json'`);
  });

  it('writes a url-encoded body encoded, with the type of the form', () => {
    const body: Body = {
      schemaVersion: BODY_SCHEMA_VERSION,
      mode: 'urlEncoded',
      rows: [row('a', '1'), row('b c', 'x&y'), row('off', '2', false)],
    };
    const text = exportCurl(build('https://a.test', { method: 'POST', body }));
    expect(text).toContain(`--data-raw 'a=1&b+c=x%26y'`);
    expect(text).toContain(`-H 'Content-Type: application/x-www-form-urlencoded'`);
  });

  it('writes a GraphQL body as its JSON and throws for variables that are not JSON', () => {
    const body: Body = { schemaVersion: BODY_SCHEMA_VERSION, mode: 'graphql', query: '{ me }', variables: '{"a":1}' };
    const text = exportCurl(build('https://a.test', { method: 'POST', body }));
    expect(text).toContain(`--data-raw '{"query":"{ me }","variables":{"a":1}}'`);
    expect(text).toContain(`-H 'Content-Type: application/json'`);
    expect(() => exportCurl(build('https://a.test', { method: 'POST', body: { ...body, variables: '{' } }))).toThrow(
      BodyError,
    );
  });

  it('writes a binary body as --data-binary @path and no content type', () => {
    const body: Body = { schemaVersion: BODY_SCHEMA_VERSION, mode: 'binary', path: '/tmp/a b.bin' };
    const text = exportCurl(build('https://a.test', { method: 'PUT', body }));
    expect(text).toContain(`--data-binary '@/tmp/a b.bin'`);
    expect(text).not.toContain('Content-Type');
  });

  it('writes form-data fields: literal text, typed text and one option per file', () => {
    const body: Body = {
      schemaVersion: BODY_SCHEMA_VERSION,
      mode: 'formData',
      fields: [
        { ...BLANK_FIELD, key: 'name', value: '@Ada' },
        { ...BLANK_FIELD, key: 'note', value: 'hi', contentType: 'text/plain' },
        {
          ...BLANK_FIELD,
          key: 'doc',
          kind: 'file',
          files: ['/tmp/a.pdf', '/tmp/b.pdf'],
          contentType: 'application/pdf',
        },
        { ...BLANK_FIELD, key: 'img', kind: 'file', files: ['/tmp/c.png'] },
        { ...BLANK_FIELD, key: 'off', value: 'x', enabled: false },
        { ...BLANK_FIELD, key: '', value: 'no key' },
      ],
    };
    const text = exportCurl(build('https://a.test', { method: 'POST', body }));
    expect(text).toBe(
      [
        `curl 'https://a.test'`,
        `--form-string 'name=@Ada'`,
        `-F 'note=hi;type=text/plain'`,
        `-F 'doc=@/tmp/a.pdf;type=application/pdf'`,
        `-F 'doc=@/tmp/b.pdf;type=application/pdf'`,
        `-F 'img=@/tmp/c.png'`,
      ].join(' \\\n  '),
    );
  });
});

describe('request to cURL to request', () => {
  const same = (request: HttpRequest, back: HttpRequest): void => {
    expect(back.method).toBe(request.method);
    expect(back.url).toBe(request.url);
    expect(back.params).toEqual(request.params);
    expect(back.verifyTls).toBe(request.verifyTls);
    expect(settingsOf(back).followRedirects).toBe(settingsOf(request).followRedirects);
    expect(back.body).toEqual(request.body);
    expect(back.headers.filter((header) => header.key !== 'Content-Type')).toEqual(request.headers);
    expect(exportCurl(back)).toBe(exportCurl(request));
  };

  it('keeps a GET with headers, query and redirect following', () => {
    const request = withVerifyTls(
      build('https://a.test/p?x=1&y=two', {
        headers: [row('Accept', 'application/json'), row('X-A', 'a: b')],
        follow: true,
      }),
      false,
    );
    same(request, roundTrip(request));
  });

  it('keeps a JSON body with quotes, new lines and a single quote', () => {
    const request = build('https://a.test/items', {
      method: 'PUT',
      body: raw('{\n  "name": "it\'s \\"x\\"",\n  "n": 1\n}', 'json'),
      headers: [row('X-Token', 'abc')],
    });
    const back = roundTrip(request);
    same(request, back);
    expect(back.headers.map((header) => header.key)).toContain('Content-Type');
  });

  it('keeps text, XML and an empty body', () => {
    same(
      build('https://a.test', { method: 'POST', body: raw('plain text') }),
      roundTrip(build('https://a.test', { method: 'POST', body: raw('plain text') })),
    );
    const xml = build('https://a.test', { method: 'POST', body: raw('<a>1</a>', 'xml') });
    same(xml, roundTrip(xml));
    const none = build('https://a.test', { method: 'PATCH' });
    same(none, roundTrip(none));
  });

  it('keeps a url-encoded body with spaces, symbols and non-ASCII text', () => {
    const body: Body = {
      schemaVersion: BODY_SCHEMA_VERSION,
      mode: 'urlEncoded',
      rows: [row('q', 'a b&c=d'), row('name', 'Ada Ñ 😀'), row('empty', '')],
    };
    const request = build('https://a.test/form', { method: 'POST', body });
    same(request, roundTrip(request));
  });

  it('keeps form-data text and file fields', () => {
    const body: Body = {
      schemaVersion: BODY_SCHEMA_VERSION,
      mode: 'formData',
      fields: [
        { ...BLANK_FIELD, key: 'name', value: 'Ada; type=x' },
        { ...BLANK_FIELD, key: 'doc', kind: 'file', files: ['/tmp/a b.pdf'], contentType: 'application/pdf' },
        { ...BLANK_FIELD, key: 'note', value: 'hi', contentType: 'text/plain' },
      ],
    };
    const request = build('https://a.test/upload', { method: 'POST', body });
    same(request, roundTrip(request));
  });

  it('keeps a binary body', () => {
    const body: Body = { schemaVersion: BODY_SCHEMA_VERSION, mode: 'binary', path: "/tmp/it's.bin" };
    const request = build('https://a.test/upload', { method: 'PUT', body });
    same(request, roundTrip(request));
  });

  it('keeps a custom method', () => {
    const request = build('https://a.test', { method: 'PURGE' });
    same(request, roundTrip(request));
  });
});
