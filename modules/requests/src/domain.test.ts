import { describe, expect, it } from 'vitest';
import {
  InvalidMethodError,
  NEW_ITEMS,
  ProtocolLockedError,
  assertValidMethod,
  decodeSelection,
  effectiveUrl,
  urlToSend,
  encodeComponent,
  encodeSelection,
  encodeUrl,
  ensureScheme,
  fromBulkText,
  isStandardMethod,
  isValidMethod,
  markSaved,
  mergeQuery,
  newHttpRequest,
  parseUrl,
  pathVariableNames,
  replaceQuery,
  serializeUrl,
  syncPathVariables,
  toBulkText,
  withEncoding,
  withMethod,
  withName,
  withParams,
  withPathVariables,
  withProtocol,
  withUrl,
  ALLOWED,
  type Param,
} from './index.js';

const row = (key: string, value: string, enabled = true, description = ''): Param => ({
  enabled,
  key,
  value,
  description,
});

describe('URL parser and serializer', () => {
  it.each([
    'https://postman-echo.com/get?foo=bar',
    'https://user:pw@host.test:8080/a/b?x=1&y=2#frag',
    'host.test/path',
    '{{baseUrl}}/users/:id?x=1',
    '',
    '/only/path',
    'http://h?',
    'http://h#',
    'http://h/a b/ü?q=a b#f f',
  ])('Given %j, when parsed and serialized, then the same text comes back', (text) => {
    expect(serializeUrl(parseUrl(text))).toBe(text);
  });

  it('Given text with a line break, when parsed, then it is kept whole as the host and restored unchanged', () => {
    expect(serializeUrl(parseUrl('http://h#a\nb'))).toBe('http://h#a\nb');
  });

  it('Given a full URL, when parsed, then every component is found', () => {
    expect(parseUrl('https://u:p@h.test:81/a/b?x=1#f')).toEqual({
      scheme: 'https',
      userinfo: 'u:p',
      host: 'h.test:81',
      path: '/a/b',
      query: 'x=1',
      fragment: 'f',
    });
  });

  it('Given a URL without a scheme, then http:// is assumed and shown; empty text, variables and schemes are left alone', () => {
    expect(ensureScheme('postman-echo.com/get')).toBe('http://postman-echo.com/get');
    expect(ensureScheme('')).toBe('');
    expect(ensureScheme('  ')).toBe('  ');
    expect(ensureScheme('{{baseUrl}}/x')).toBe('{{baseUrl}}/x');
    expect(ensureScheme('https://x.test')).toBe('https://x.test');
    expect(ensureScheme('ws://x.test')).toBe('ws://x.test');
  });
});

describe('URL encoding', () => {
  it('Given characters of each component, when encoded, then path, query and userinfo are encoded per their rules and the host is untouched', () => {
    expect(encodeUrl('http://us er:p@ss@h ost/a b/c%20d/é?q=a b&r={x}#fr ag')).toBe(
      'http://us%20er:p%40ss@h ost/a%20b/c%20d/%C3%A9?q=a%20b&r=%7Bx%7D#fr%20ag',
    );
  });

  it('Given a URL with only a host and a path, when encoded, then components that are absent stay absent', () => {
    expect(encodeUrl('http://h/a b')).toBe('http://h/a%20b');
  });

  it('Given variables, percent escapes and path variables, when encoded, then they are left alone and encoding twice changes nothing', () => {
    const once = encodeUrl('{{baseUrl}}/users/:id/%7e?q={{term}} x');
    expect(once).toBe('{{baseUrl}}/users/:id/%7e?q={{term}}%20x');
    expect(encodeUrl(once)).toBe(once);
  });

  it('Given a stray percent sign and a character outside the BMP, when encoded, then both are encoded as UTF-8 bytes', () => {
    expect(encodeComponent('100%', ALLOWED.path)).toBe('100%25');
    expect(encodeComponent('😀', ALLOWED.path)).toBe('%F0%9F%98%80');
    expect(encodeComponent('', ALLOWED.path)).toBe('');
  });

  it('Given selected text, when EncodeURIComponent and DecodeURIComponent run, then they convert it and leave invalid text as it is', () => {
    expect(encodeSelection('a b&c=d/é')).toBe('a%20b%26c%3Dd%2F%C3%A9');
    expect(decodeSelection('a%20b%26c')).toBe('a b&c');
    expect(decodeSelection('100%')).toBe('100%');
  });
});

describe('methods', () => {
  it('Given tokens, when validated, then any token is a method and anything else is refused', () => {
    expect(isValidMethod('PURGE')).toBe(true);
    expect(isValidMethod('M-SEARCH')).toBe(true);
    expect(isValidMethod('')).toBe(false);
    expect(isValidMethod('BAD METHOD')).toBe(false);
    expect(assertValidMethod('LINK')).toBe('LINK');
    expect(() => assertValidMethod('a b')).toThrow(InvalidMethodError);
    expect(() => assertValidMethod('a b')).toThrow('"a b" is not a valid HTTP method.');
  });

  it('Given the standard methods, when asked, then only they are standard', () => {
    expect(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'].every(isStandardMethod)).toBe(true);
    expect(isStandardMethod('PURGE')).toBe(false);
  });
});

describe('Params table and URL synchronisation', () => {
  it('Given a query in the URL, when merged into an empty table, then each pair becomes an enabled row', () => {
    expect(mergeQuery([], 'foo=bar&flag&k=a=b')).toEqual([row('foo', 'bar'), row('flag', ''), row('k', 'a=b')]);
    expect(mergeQuery([], undefined)).toEqual([]);
    expect(mergeQuery([], '')).toEqual([]);
  });

  it('Given disabled rows and descriptions, when the URL changes, then disabled rows stay, enabled rows follow the URL and keep their descriptions', () => {
    const before = [row('a', '1', true, 'first'), row('off', 'x', false, 'kept'), row('b', '2', true, 'second')];
    expect(mergeQuery(before, 'a=9&c=3&d=4')).toEqual([
      row('a', '9', true, 'first'),
      row('off', 'x', false, 'kept'),
      row('c', '3', true, 'second'),
      row('d', '4'),
    ]);
    expect(mergeQuery(before, 'a=9')).toEqual([row('a', '9', true, 'first'), row('off', 'x', false, 'kept')]);
  });

  it('Given duplicates, when merged, then both rows are kept in order', () => {
    expect(mergeQuery([], 'a=1&a=2')).toEqual([row('a', '1'), row('a', '2')]);
  });

  it('Given a table, when the URL is rebuilt, then only enabled non-empty rows are in the query and the rest of the URL is kept', () => {
    const params = [row('a', '1'), row('off', 'x', false), row('', ''), row('', 'v'), row('k', '')];
    expect(replaceQuery('https://h.test/p#f', params)).toBe('https://h.test/p?a=1&=v&k=#f');
    expect(replaceQuery('https://h.test/p?old=1', [row('off', 'x', false)])).toBe('https://h.test/p');
  });

  it('Given a URL, when path variables are read, then :names are found once each and non-variables are ignored', () => {
    expect(pathVariableNames('https://h.test/users/:id/posts/:post-id/:id?x=:no')).toEqual(['id', 'post-id']);
    expect(pathVariableNames('https://h.test/a:b/:1x')).toEqual([]);
  });

  it('Given path variables with values, when the URL changes, then known names keep their data, new names start empty and removed names go', () => {
    const before = [{ key: 'id', value: '7', description: 'user' }];
    expect(syncPathVariables(before, 'http://h/:id/:name')).toEqual([
      { key: 'id', value: '7', description: 'user' },
      { key: 'name', value: '', description: '' },
    ]);
    expect(syncPathVariables(before, 'http://h/none')).toEqual([]);
  });
});

describe('bulk edit', () => {
  it('Given a table, when written as text, then each row is a key:value line and disabled rows start with //', () => {
    expect(toBulkText([row('a', '1'), row('b', '2', false), row('', '')])).toBe('a:1\n//b:2');
    expect(toBulkText([])).toBe('');
  });

  it('Given bulk text, when read, then lines become rows, blank lines are skipped, the first colon splits and descriptions return by key', () => {
    const previous = [row('a', '1', true, 'note')];
    expect(fromBulkText('a:1\n\n//b:2:3\nnovalue\n  ', previous)).toEqual([
      row('a', '1', true, 'note'),
      row('b', '2:3', false),
      row('novalue', ''),
    ]);
  });

  it('Given a table, when written and read back, then the rows are the same', () => {
    const table = [row('a', '1'), row('b', 'x:y', false)];
    expect(fromBulkText(toBulkText(table), table)).toEqual(table);
  });
});

describe('request model', () => {
  it('Given a new request, when created, then it is an unsaved Untitled Request with GET and an empty URL', () => {
    expect(newHttpRequest()).toEqual({
      protocol: 'http',
      name: 'Untitled Request',
      method: 'GET',
      url: '',
      params: [],
      pathVariables: [],
      encodeUrlAutomatically: true,
      verifyTls: true,
      persistLastResponse: false,
      headers: [],
      disabledGenerated: [],
      settings: {},
      body: { schemaVersion: 1, mode: 'none' },
      saved: false,
    });
  });

  it('Given the URL https://postman-echo.com/get?foo=bar, when typed, then the Params table shows foo=bar', () => {
    expect(withUrl(newHttpRequest(), 'https://postman-echo.com/get?foo=bar').params).toEqual([row('foo', 'bar')]);
  });

  it('Given a parameter row, when its checkbox is cleared, then it leaves the URL but stays in the table', () => {
    const typed = withUrl(newHttpRequest(), 'https://h.test/get?foo=bar&page=2');
    const off = withParams(
      typed,
      typed.params.map((p) => (p.key === 'page' ? { ...p, enabled: false } : p)),
    );
    expect(off.url).toBe('https://h.test/get?foo=bar');
    expect(off.params).toHaveLength(2);
    expect(withUrl(off, off.url).params).toEqual(off.params);
  });

  it('Given a table edit, when a value changes, then the URL follows', () => {
    const typed = withUrl(newHttpRequest(), 'https://h.test/get?foo=bar');
    expect(withParams(typed, [row('foo', 'baz'), row('n', '1')]).url).toBe('https://h.test/get?foo=baz&n=1');
  });

  it('Given a URL with :id, when typed, then the Path Variables table has id and edits keep it', () => {
    const typed = withUrl(newHttpRequest(), 'https://h.test/users/:id');
    expect(typed.pathVariables).toEqual([{ key: 'id', value: '', description: '' }]);
    const edited = withPathVariables(typed, [{ key: 'id', value: '5', description: '' }]);
    expect(withUrl(edited, 'https://h.test/users/:id/x').pathVariables[0]?.value).toBe('5');
  });

  it('Given edits of method, name and encoding, when applied, then each changes only its field; an invalid method is refused', () => {
    const base = newHttpRequest();
    expect(withMethod(base, 'PURGE').method).toBe('PURGE');
    expect(() => withMethod(base, 'bad method')).toThrow(InvalidMethodError);
    expect(withName(base, 'List users').name).toBe('List users');
    expect(withEncoding(base, false).encodeUrlAutomatically).toBe(false);
  });

  it('Given an unsaved request, when the type is switched, then it changes; after the first save it is fixed', () => {
    const base = newHttpRequest();
    expect(withProtocol(base, 'websocket').protocol).toBe('websocket');
    expect(() => withProtocol(markSaved(base), 'websocket')).toThrow(ProtocolLockedError);
    expect(() => withProtocol(markSaved(base), 'websocket')).toThrow('cannot be changed');
  });

  it('Given the encode switch, when the URL has unsafe characters, then the effective URL is encoded only when it is on', () => {
    const typed = withUrl(newHttpRequest(), 'http://h.test/a b?q=c d');
    expect(effectiveUrl(typed)).toBe('http://h.test/a%20b?q=c%20d');
    expect(effectiveUrl(withEncoding(typed, false))).toBe('http://h.test/a b?q=c d');
  });

  it('Given path variables, when the URL to send is built, then filled `:name` segments are replaced and empty or unknown ones stay', () => {
    const typed = withUrl(newHttpRequest(), 'http://h.test/users/:id/posts/:post/:other?x=1');
    const filled = withPathVariables(typed, [
      { key: 'id', value: '42', description: '' },
      { key: 'post', value: '', description: '' },
    ]);
    expect(urlToSend(filled)).toBe('http://h.test/users/42/posts/:post/:other?x=1');
    expect(
      urlToSend(withEncoding(withPathVariables(filled, [{ key: 'id', value: 'a b', description: '' }]), false)),
    ).toBe('http://h.test/users/a b/posts/:post/:other?x=1');
  });
});

describe('New dialog catalogue', () => {
  it('Given the catalogue, when listed, then request types come before element types, only HTTP and Collection are available and each has a description', () => {
    const groups = NEW_ITEMS.map((item) => item.group);
    expect(groups.indexOf('element')).toBeGreaterThan(groups.lastIndexOf('request'));
    expect(NEW_ITEMS.filter((item) => item.available).map((item) => item.id)).toEqual(['http', 'collection']);
    expect(NEW_ITEMS.every((item) => item.description.length > 0 && item.label.length > 0)).toBe(true);
    for (const id of ['http', 'graphql', 'grpc', 'websocket', 'socketio', 'mqtt', 'kafka', 'mcp', 'data', 'ai']) {
      expect(NEW_ITEMS.some((item) => item.id === id)).toBe(true);
    }
    for (const id of [
      'collection',
      'environment',
      'specification',
      'mock',
      'simulation',
      'flow',
      'dataset',
      'workspace',
    ]) {
      expect(NEW_ITEMS.some((item) => item.id === id)).toBe(true);
    }
  });
});
