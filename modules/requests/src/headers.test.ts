import { describe, expect, it } from 'vitest';
import {
  CALCULATED,
  HEADER_NAMES,
  appendHeaders,
  generatedHeaders,
  headerCount,
  newHttpRequest,
  resolveHeaders,
  suggestHeaderNames,
  suggestHeaderValues,
  updateRequestDraft,
  withGeneratedHeader,
  withHeaders,
  type HeaderContext,
  type Param,
} from './index.js';

const row = (key: string, value: string, enabled = true): Param => ({ enabled, key, value, description: '' });
const context = (extra: Partial<HeaderContext> = {}): HeaderContext => ({
  url: 'https://api.example.com/v1',
  token: 'token-1',
  ...extra,
});
const names = (list: readonly { readonly name: string }[]): string[] => list.map((header) => header.name);

describe('generated headers', () => {
  it('Given a URL, when the headers are generated, then the fixed ones, the host and the client token are listed with their origin', () => {
    const list = generatedHeaders(context());
    expect(names(list)).toEqual([
      'User-Agent',
      'Accept',
      'Accept-Encoding',
      'Connection',
      'Cache-Control',
      'Host',
      'API-Client-Token',
    ]);
    expect(list.find((header) => header.name === 'Host')).toMatchObject({ value: 'api.example.com', origin: 'client' });
    expect(list.find((header) => header.name === 'User-Agent')?.origin).toBe('settings');
  });

  it('Given an empty URL, when the headers are generated, then the host is calculated when the request is sent', () => {
    expect(generatedHeaders(context({ url: '' })).find((header) => header.name === 'Host')?.value).toBe(CALCULATED);
  });

  it('Given a body, when the headers are generated, then Content-Type and Content-Length come from the body', () => {
    const list = generatedHeaders(context({ body: { contentType: 'application/json', length: 12 } }));
    expect(list.filter((header) => header.origin === 'body')).toEqual([
      { name: 'Content-Type', value: 'application/json', origin: 'body' },
      { name: 'Content-Length', value: '12', origin: 'body' },
    ]);
  });

  it('Given a body without a media type, when the headers are generated, then only Content-Length is added', () => {
    const list = generatedHeaders(context({ body: { length: 0 } }));
    expect(names(list.filter((header) => header.origin === 'body'))).toEqual(['Content-Length']);
  });

  it('Given authorization and a cookie, when the headers are generated, then they appear with their origins', () => {
    const list = generatedHeaders(context({ authorization: 'Bearer x', cookie: 'a=b' }));
    expect(list.filter((header) => header.origin === 'auth' || header.origin === 'cookie')).toEqual([
      { name: 'Authorization', value: 'Bearer x', origin: 'auth' },
      { name: 'Cookie', value: 'a=b', origin: 'cookie' },
    ]);
  });
});

describe('header merge', () => {
  it('Given no user headers, when resolved, then every generated header is sent', () => {
    const { sent, entries } = resolveHeaders(newHttpRequest(), context());
    expect(sent).toHaveLength(7);
    expect(entries.every((entry) => entry.status === 'sent')).toBe(true);
  });

  it('Given a user header with the name of a generated one in another case, when resolved, then the user value wins and the generated one is overridden', () => {
    const request = withHeaders(newHttpRequest(), [row('user-agent', 'mine')]);
    const { sent, entries } = resolveHeaders(request, context());
    expect(sent.filter((header) => header.name.toLowerCase() === 'user-agent')).toEqual([
      { name: 'user-agent', value: 'mine' },
    ]);
    expect(entries.find((entry) => entry.name === 'User-Agent')?.status).toBe('overridden');
    expect(entries.find((entry) => entry.name === 'user-agent')).toMatchObject({ origin: 'user', status: 'sent' });
  });

  it('Given a generated header switched off, when resolved, then it is not sent and is shown as disabled', () => {
    const request = withGeneratedHeader(newHttpRequest(), 'User-Agent', true);
    const { sent, entries } = resolveHeaders(request, context());
    expect(names(sent)).not.toContain('User-Agent');
    expect(entries.find((entry) => entry.name === 'User-Agent')?.status).toBe('disabled');
  });

  it('Given a generated header switched off and the same header added by the user, when resolved, then the user header is sent', () => {
    const request = withHeaders(withGeneratedHeader(newHttpRequest(), 'User-Agent', true), [row('User-Agent', 'mine')]);
    const { sent } = resolveHeaders(request, context());
    expect(sent.filter((header) => header.name === 'User-Agent')).toEqual([{ name: 'User-Agent', value: 'mine' }]);
  });

  it('Given a disabled user header, when resolved, then it is not sent and does not override the generated one', () => {
    const request = withHeaders(newHttpRequest(), [row('Accept', 'text/plain', false)]);
    const { sent, entries } = resolveHeaders(request, context());
    expect(sent.find((header) => header.name === 'Accept')?.value).toBe('*/*');
    expect(entries.find((entry) => entry.origin === 'user')?.status).toBe('disabled');
  });

  it('Given user headers with an empty key or repeated names, when resolved, then empty keys are ignored and repeats are all sent in order', () => {
    const request = withHeaders(newHttpRequest(), [row('X-A', '1'), row('', 'orphan'), row(' X-A ', '2')]);
    const { sent } = resolveHeaders(request, context());
    expect(sent.filter((header) => header.name === 'X-A')).toEqual([
      { name: 'X-A', value: '1' },
      { name: 'X-A', value: '2' },
    ]);
    expect(sent.some((header) => header.value === 'orphan')).toBe(false);
  });

  it('Given a body and a user Content-Type, when resolved, then Content-Length is computed and the user media type is kept', () => {
    const request = withHeaders(newHttpRequest(), [row('Content-Type', 'text/csv')]);
    const { sent } = resolveHeaders(request, context({ body: { contentType: 'application/json', length: 5 } }));
    expect(sent.filter((header) => header.name === 'Content-Type')).toEqual([
      { name: 'Content-Type', value: 'text/csv' },
    ]);
    expect(sent.find((header) => header.name === 'Content-Length')?.value).toBe('5');
  });
});

describe('header edits', () => {
  it('Given a switched off generated header, when it is switched on again, then it is no longer listed; names are case-insensitive', () => {
    const off = withGeneratedHeader(withGeneratedHeader(newHttpRequest(), 'Accept', true), 'ACCEPT', true);
    expect(off.disabledGenerated).toEqual(['accept']);
    expect(withGeneratedHeader(off, 'accept', false).disabledGenerated).toEqual([]);
  });

  it('Given draft changes, when headers and a generated switch are edited, then the request follows', () => {
    const edited = updateRequestDraft(newHttpRequest(), { kind: 'headers', headers: [row('X', '1')] });
    expect(edited.headers).toEqual([row('X', '1')]);
    expect(
      updateRequestDraft(edited, { kind: 'generatedHeader', name: 'Accept', disabled: true }).disabledGenerated,
    ).toEqual(['accept']);
  });

  it('Given headers, when counted, then only enabled rows with a key count', () => {
    expect(headerCount([row('A', '1'), row('B', '2', false), row('', 'x'), row('C', '')])).toBe(2);
  });

  it('Given a preset of three headers, when it is applied, then the three are appended as enabled rows', () => {
    const next = appendHeaders(
      [row('Existing', '1')],
      [
        { key: 'A', value: '1' },
        { key: 'B', value: '2' },
        { key: 'C', value: '3' },
      ],
    );
    expect(next.map((header) => header.key)).toEqual(['Existing', 'A', 'B', 'C']);
    expect(next.slice(1).every((header) => header.enabled && header.description === '')).toBe(true);
  });
});

describe('header catalog', () => {
  it('Given typed text, when names are suggested, then the matching standard names are returned case-insensitively', () => {
    expect(suggestHeaderNames('content-t')).toEqual(['Content-Type']);
    expect(suggestHeaderNames('')).toEqual([...HEADER_NAMES]);
    expect(suggestHeaderNames('zzz')).toEqual([]);
  });

  it('Given a header name, when values are suggested, then common values such as media types are returned; unknown names have none', () => {
    expect(suggestHeaderValues(' Content-Type ')).toContain('application/json');
    expect(suggestHeaderValues('X-Unknown')).toEqual([]);
  });
});
