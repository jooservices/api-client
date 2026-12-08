import { settingsOf, type Body, type HttpRequest } from '@api-client/requests';
import { describe, expect, it } from 'vitest';
import { importCurl, looksLikeCurl } from './curl/import.js';

function imported(text: string): { request: HttpRequest; unsupported: readonly string[] } {
  const result = importCurl(text);
  if (!result.ok) throw new Error(`not imported: ${result.message}`);
  return result;
}

/** `user:password` written at run time, so that the source holds no literal credentials. */
const login = (user: string, password: string): string => `${user}:${password}`;

const headersOf = (request: HttpRequest): string[] => request.headers.map((row) => `${row.key}: ${row.value}`);
const rawOf = (body: Body): string => (body.mode === 'raw' ? body.text : '');

describe('looksLikeCurl', () => {
  it('accepts curl and curl.exe, in any case and after white space', () => {
    expect(looksLikeCurl('curl https://a.test')).toBe(true);
    expect(looksLikeCurl('  CURL.exe -s')).toBe(true);
    expect(looksLikeCurl('curl')).toBe(true);
  });

  it('refuses everything else', () => {
    expect(looksLikeCurl('https://a.test')).toBe(false);
    expect(looksLikeCurl('curly https://a.test')).toBe(false);
    expect(looksLikeCurl('')).toBe(false);
  });
});

describe('importCurl, results that are not a request', () => {
  it('says when the text is not cURL', () => {
    expect(importCurl('https://a.test')).toEqual({
      ok: false,
      reason: 'notRecognised',
      message: 'The text is not a cURL command.',
    });
  });

  it('says when there is no URL', () => {
    expect(importCurl('curl -s -X POST')).toMatchObject({ ok: false, reason: 'noUrl' });
  });

  it('reports a quote that is not closed and an option without its value', () => {
    expect(importCurl(`curl 'https://a.test`)).toEqual({
      ok: false,
      reason: 'syntax',
      message: 'A quote is not closed.',
    });
    expect(importCurl('curl https://a.test -H')).toEqual({
      ok: false,
      reason: 'syntax',
      message: 'The option -H needs a value.',
    });
  });
});

describe('importCurl, the request line', () => {
  it('reads a plain GET, adds the scheme curl assumes and follows no redirect', () => {
    const { request, unsupported } = imported('curl example.test/a?x=1&y=2');
    expect(request.method).toBe('GET');
    expect(request.url).toBe('http://example.test/a?x=1&y=2');
    expect(request.params.map((row) => `${row.key}=${row.value}`)).toEqual(['x=1', 'y=2']);
    expect(request.verifyTls).toBe(true);
    expect(settingsOf(request).followRedirects).toBe(false);
    expect(request.body.mode).toBe('none');
    expect(unsupported).toEqual([]);
  });

  it('reads the URL from --url and after --', () => {
    expect(imported('curl --url https://a.test/one').request.url).toBe('https://a.test/one');
    expect(imported('curl --url=https://a.test/two').request.url).toBe('https://a.test/two');
    expect(imported('curl -- -odd').request.url).toBe('http://-odd');
  });

  it('reads the method from -X in every spelling', () => {
    for (const text of [
      'curl -X PUT https://a.test',
      'curl -XPUT https://a.test',
      'curl --request PUT https://a.test',
      'curl --request=PUT https://a.test',
    ]) {
      expect(imported(text).request.method).toBe('PUT');
    }
  });

  it('keeps a custom method and reports one that is not a token', () => {
    expect(imported('curl -X PURGE https://a.test').request.method).toBe('PURGE');
    const bad = imported(`curl -X 'NOT OK' https://a.test`);
    expect(bad.request.method).toBe('GET');
    expect(bad.unsupported).toEqual(['-X NOT OK']);
    expect(imported(`curl -X 'NOT OK' -d a=1 https://a.test`).request.method).toBe('POST');
  });

  it('uses POST when there is a body and no method', () => {
    expect(imported('curl -d a=1 https://a.test').request.method).toBe('POST');
    expect(imported('curl -F a=1 https://a.test').request.method).toBe('POST');
  });

  it('reads -L, -k and their long names', () => {
    const { request } = imported('curl -sSLk https://a.test');
    expect(settingsOf(request).followRedirects).toBe(true);
    expect(request.verifyTls).toBe(false);
    expect(imported('curl --location --insecure https://a.test').request.verifyTls).toBe(false);
  });

  it('reports a second URL', () => {
    const { request, unsupported } = imported('curl https://a.test/one https://a.test/two');
    expect(request.url).toBe('https://a.test/one');
    expect(unsupported).toEqual(['more than one URL']);
  });

  it('ignores the options that only change the output', () => {
    expect(
      imported('curl -s -S -v -# --silent --show-error --verbose --progress-bar https://a.test').unsupported,
    ).toEqual([]);
  });

  it('reports what it does not import once, as written, and does not read the value as the URL', () => {
    const { request, unsupported } = imported(
      'curl -o out.txt --output=again.txt --max-time 5 -A agent --user-agent x -I -o more.txt https://a.test',
    );
    expect(request.url).toBe('https://a.test');
    expect(unsupported).toEqual(['-o', '--output', '--max-time', '-A', '--user-agent', '-I']);
  });
});

describe('importCurl, headers and the options that make one', () => {
  it('reads -H in every spelling, trims it and leaves out a header without a value', () => {
    const { request } = imported(
      `curl -H 'Accept: text/plain' -HX-A:1 --header 'X-B :  2 ' --header=X-C:3 -H 'X-Empty:' -H 'X-None' https://a.test`,
    );
    expect(headersOf(request)).toEqual(['Accept: text/plain', 'X-A: 1', 'X-B: 2', 'X-C: 3']);
  });

  it('makes a Basic Authorization from -u, with and without a password', () => {
    expect(headersOf(imported(`curl -u ${login('ada', 'secret')} https://a.test`).request)).toEqual([
      'Authorization: Basic YWRhOnNlY3JldA==',
    ]);
    expect(headersOf(imported('curl --user ada https://a.test').request)).toEqual(['Authorization: Basic YWRhOg==']);
    expect(headersOf(imported(`curl -u ${login('ñ', 'p')} https://a.test`).request)).toEqual([
      'Authorization: Basic w7E6cA==',
    ]);
  });

  it('keeps the Authorization header that was written', () => {
    expect(
      headersOf(imported(`curl -u ${login('a', 'b')} -H 'authorization: Bearer t' https://a.test`).request),
    ).toEqual(['authorization: Bearer t']);
  });

  it('makes a Cookie header from -b and reports a cookie file', () => {
    expect(headersOf(imported(`curl -b 'a=1; b=2' https://a.test`).request)).toEqual(['Cookie: a=1; b=2']);
    expect(headersOf(imported(`curl --cookie=a=1 https://a.test`).request)).toEqual(['Cookie: a=1']);
    const file = imported('curl -b jar.txt https://a.test');
    expect(file.request.headers).toEqual([]);
    expect(file.unsupported).toEqual(['-b file']);
  });

  it('makes an Accept-Encoding header from --compressed unless one was written', () => {
    expect(headersOf(imported('curl --compressed https://a.test').request)).toEqual([
      'Accept-Encoding: gzip, deflate, br',
    ]);
    expect(headersOf(imported(`curl --compressed -H 'Accept-Encoding: gzip' https://a.test`).request)).toEqual([
      'Accept-Encoding: gzip',
    ]);
  });
});

describe('importCurl, the body', () => {
  it('turns -d pairs into a form table, joined with & and decoded', () => {
    const { request } = imported('curl -d a=1 -d b=x%20y+z --data c=3 --data-ascii d= https://a.test');
    expect(request.body).toMatchObject({
      mode: 'urlEncoded',
      rows: [
        { enabled: true, key: 'a', value: '1' },
        { enabled: true, key: 'b', value: 'x y z' },
        { enabled: true, key: 'c', value: '3' },
        { key: 'd', value: '' },
      ],
    });
    expect(request.headers).toEqual([]);
  });

  it('keeps text that is not pairs as plain text and says what cURL sends for it', () => {
    for (const data of ['hello', 'a=1&b', '=1', 'a=%zz', '']) {
      const { request } = imported(`curl -d '${data}' https://a.test`);
      expect(request.body).toMatchObject({ mode: 'raw', language: 'text', text: data });
      expect(headersOf(request)).toEqual(['Content-Type: application/x-www-form-urlencoded']);
    }
  });

  it('keeps a form type that was written and pairs that are not pairs as text without a second header', () => {
    const { request } = imported(
      `curl -H 'Content-Type: application/x-www-form-urlencoded; charset=utf-8' -d hello https://a.test`,
    );
    expect(request.body).toMatchObject({ mode: 'raw', text: 'hello' });
    expect(headersOf(request)).toEqual(['Content-Type: application/x-www-form-urlencoded; charset=utf-8']);
  });

  it('picks the mode from the media type', () => {
    const cases: [string, string][] = [
      ['application/json', 'json'],
      ['application/vnd.api+json; charset=utf-8', 'json'],
      ['application/xml', 'xml'],
      ['text/xml', 'xml'],
      ['application/soap+xml', 'xml'],
      ['text/html', 'html'],
      ['application/javascript', 'javascript'],
      ['text/javascript', 'javascript'],
      ['text/plain', 'text'],
      ['application/octet-stream', 'text'],
    ];
    for (const [type, language] of cases) {
      const { request } = imported(`curl -H 'Content-Type: ${type}' --data-raw '{"a":1}' https://a.test`);
      expect(request.body).toMatchObject({ mode: 'raw', language, text: '{"a":1}' });
      expect(headersOf(request)).toEqual([`Content-Type: ${type}`]);
    }
  });

  it('reads the header name of the content type in any case', () => {
    const { request } = imported(`curl -H 'content-TYPE: Application/JSON' -d '{}' https://a.test`);
    expect(request.body).toMatchObject({ mode: 'raw', language: 'json' });
  });

  it('does not read @ in --data-raw, but reports it in -d and --data-binary with other data', () => {
    expect(
      rawOf(imported(`curl --data-raw '@not-a-file' -H 'Content-Type: text/plain' https://a.test`).request.body),
    ).toBe('@not-a-file');
    const mixed = imported(`curl -d @a.json --data-binary @b.bin -d x=1 --data-binary 'y=2' https://a.test`);
    expect(mixed.unsupported).toEqual(['-d @file', '--data-binary @file']);
    expect(mixed.request.body).toMatchObject({
      mode: 'urlEncoded',
      rows: [
        { key: 'x', value: '1' },
        { key: 'y', value: '2' },
      ],
    });
  });

  it('reads a --data-raw piece that names a file as text', () => {
    expect(imported(`curl --data-raw @a https://a.test`).unsupported).toEqual([]);
  });

  it('turns a single --data-binary @file into a binary body', () => {
    const { request, unsupported } = imported('curl --data-binary @/tmp/photo.png https://a.test');
    expect(request.body).toMatchObject({ mode: 'binary', path: '/tmp/photo.png' });
    expect(unsupported).toEqual([]);
  });

  it('encodes --data-urlencode the way cURL does', () => {
    const { request } = imported(
      `curl --data-urlencode 'a=x y&z' --data-urlencode '=lone value' --data-urlencode "plain!'()*" https://a.test`,
    );
    expect(request.body).toMatchObject({ mode: 'raw', text: 'a=x%20y%26z&lone%20value&plain%21%27%28%29%2A' });
  });

  it('reports --data-urlencode with a file once', () => {
    const { unsupported } = imported(
      'curl --data-urlencode @f --data-urlencode n@f2 --data-urlencode a=b https://a.test',
    );
    expect(unsupported).toEqual(['--data-urlencode @file']);
  });

  it('turns -F into a form-data body with files, types and literal values', () => {
    const { request, unsupported } = imported(
      [
        'curl https://a.test',
        `-F name=Ada`,
        `-F 'note=hello;type=text/plain'`,
        `-F 'doc=@/tmp/a.pdf;type=application/pdf;filename=x.pdf'`,
        `-F 'quoted=@"/tmp/b c.txt"'`,
        `-F 'plain=@/tmp/c.txt'`,
        `--form-string 'raw=@not-a-file;type=x'`,
        `-F novalue`,
        `-F 'inline=<body.txt'`,
        `-F 'inline2=<other.txt'`,
      ].join(' '),
    );
    expect(request.body).toMatchObject({
      mode: 'formData',
      fields: [
        { key: 'name', kind: 'text', value: 'Ada', contentType: '' },
        { key: 'note', kind: 'text', value: 'hello', contentType: 'text/plain' },
        { key: 'doc', kind: 'file', files: ['/tmp/a.pdf'], contentType: 'application/pdf' },
        { key: 'quoted', kind: 'file', files: ['/tmp/b c.txt'], contentType: '' },
        { key: 'plain', kind: 'file', files: ['/tmp/c.txt'], contentType: '' },
        { key: 'raw', kind: 'text', value: '@not-a-file;type=x', contentType: '' },
        { key: 'novalue', kind: 'text', value: '' },
      ],
    });
    expect(unsupported).toEqual(['-F name=<file']);
    expect(request.headers).toEqual([]);
  });

  it('lets -F win when -d is also written', () => {
    expect(imported('curl -d a=1 -F b=2 https://a.test').request.body.mode).toBe('formData');
  });

  it('imports the Windows CMD command Chrome copies', () => {
    const { request, unsupported } = imported(
      [
        'curl ^"https://a.test/items?id=7^" ^',
        '  -H ^"content-type: application/json^" ^',
        '  --data-raw ^"^{^\\^"name^\\^":^\\^"Ada Lovelace^\\^"^}^" ^',
        '  --compressed',
      ].join('\r\n'),
    );
    expect(request.method).toBe('POST');
    expect(request.url).toBe('https://a.test/items?id=7');
    expect(request.body).toMatchObject({ mode: 'raw', language: 'json', text: '{"name":"Ada Lovelace"}' });
    expect(headersOf(request)).toEqual(['content-type: application/json', 'Accept-Encoding: gzip, deflate, br']);
    expect(unsupported).toEqual([]);
  });
});
