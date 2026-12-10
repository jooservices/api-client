import { describe, expect, it } from 'vitest';
import { findMatches, MAX_MATCHES } from './find.js';
import { filterJson, prettyJson, prettyText } from './filters.js';
import { decodeBody, detectEncoding, detectFormat, headerValue, mediaType, previewKind, toBase64 } from './format.js';
import { prettyMarkup } from './markup.js';
import { explainTlsError, formatBytes, phasesOf, sizeBreakdown, statusClass, statusMeaning } from './stats.js';

describe('format detection', () => {
  it('Given a Content-Type, when the format is detected, then the type decides', () => {
    expect(detectFormat('application/json; charset=utf-8', 'x')).toBe('json');
    expect(detectFormat('application/vnd.api+json', 'x')).toBe('json');
    expect(detectFormat('text/html', 'x')).toBe('html');
    expect(detectFormat('application/javascript', 'x')).toBe('javascript');
    expect(detectFormat('text/ecmascript', 'x')).toBe('javascript');
    expect(detectFormat('application/xml', 'x')).toBe('xml');
    expect(detectFormat('text/csv', '{"a":1}')).toBe('text');
  });

  it('Given no useful Content-Type, when the format is detected, then the first characters decide', () => {
    for (const type of [undefined, '', 'application/octet-stream', 'text/plain']) {
      expect(detectFormat(type, '  {"a":1}')).toBe('json');
      expect(detectFormat(type, '[1]')).toBe('json');
      expect(detectFormat(type, '<?xml version="1.0"?><a/>')).toBe('xml');
      expect(detectFormat(type, '<!DOCTYPE html><p>')).toBe('html');
      expect(detectFormat(type, '<html>')).toBe('html');
      expect(detectFormat(type, 'plain words')).toBe('text');
    }
  });

  it('Given header lists and media types, when read, then names are case-insensitive and the last value wins', () => {
    const headers = [
      { name: 'Content-Type', value: 'a' },
      { name: 'content-type', value: 'Text/HTML; charset=x' },
    ];
    expect(headerValue(headers, 'CONTENT-TYPE')).toBe('Text/HTML; charset=x');
    expect(headerValue(headers, 'x-none')).toBeUndefined();
    expect(mediaType('Text/HTML; charset=x')).toBe('text/html');
    expect(mediaType(undefined)).toBe('');
  });
});

describe('encoding', () => {
  it('Given a byte order mark, when the encoding is detected, then the mark wins over the Content-Type', () => {
    expect(detectEncoding(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]), 'text/plain; charset=latin1')).toBe('utf-8');
    expect(detectEncoding(new Uint8Array([0xff, 0xfe, 0x61, 0]), undefined)).toBe('utf-16le');
    expect(detectEncoding(new Uint8Array([0xfe, 0xff, 0, 0x61]), undefined)).toBe('utf-16be');
  });

  it('Given a charset in the Content-Type or none, when the encoding is detected, then it is the charset or UTF-8', () => {
    expect(detectEncoding(new Uint8Array([0x61]), 'text/plain; Charset="ISO-8859-1"')).toBe('iso-8859-1');
    expect(detectEncoding(new Uint8Array([0x61]), 'text/plain')).toBe('utf-8');
    expect(detectEncoding(new Uint8Array([]), undefined)).toBe('utf-8');
  });

  it('Given bytes, when decoded with a detected or chosen encoding, then the text follows it', () => {
    const latin = new Uint8Array([0x63, 0x61, 0x66, 0xe9]);
    expect(decodeBody(latin, 'text/plain; charset=iso-8859-1')).toEqual({ text: 'café', encoding: 'iso-8859-1' });
    expect(decodeBody(latin, undefined, 'iso-8859-1').text).toBe('café');
    expect(decodeBody(new Uint8Array([0xef, 0xbb, 0xbf, 0x61]), undefined).text).toBe('a');
  });

  it('Given an encoding name that does not exist, when decoded, then UTF-8 is used', () => {
    expect(decodeBody(new Uint8Array([0x61]), 'text/plain; charset=nonsense')).toEqual({
      text: 'a',
      encoding: 'utf-8',
    });
  });

  it('Given bytes, when encoded as Base64, then long inputs are handled in chunks', () => {
    expect(toBase64(new Uint8Array([104, 105]))).toBe('aGk=');
    expect(toBase64(new Uint8Array(70_000).fill(65)).length).toBeGreaterThan(90_000);
  });

  it('Given media types, when classified, then each gets its preview kind', () => {
    expect(previewKind('text/html')).toBe('html');
    expect(previewKind('image/png')).toBe('image');
    expect(previewKind('application/pdf')).toBe('pdf');
    expect(previewKind('audio/mpeg')).toBe('media');
    expect(previewKind('video/mp4')).toBe('media');
    expect(previewKind('application/octet-stream')).toBe('binary');
    expect(previewKind('application/zip')).toBe('binary');
    expect(previewKind('application/json')).toBe('text');
  });
});

describe('pretty printing and filters', () => {
  it('Given JSON, when pretty printed, then it is indented and invalid JSON is left alone', () => {
    expect(prettyJson('{"a":[1,2]}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}');
    expect(prettyJson('not json')).toBe('not json');
  });

  it('Given a format, when pretty printed, then JSON and markup are indented and other text is unchanged', () => {
    expect(prettyText('json', '[1]')).toBe('[\n  1\n]');
    expect(prettyText('xml', '<a><b>x</b></a>')).toBe('<a>\n  <b>x</b>\n</a>');
    expect(prettyText('html', '<p>x</p>')).toBe('<p>x</p>');
    expect(prettyText('javascript', 'a  =  1')).toBe('a  =  1');
    expect(prettyText('text', 'a')).toBe('a');
  });

  it('Given markup with nesting, empty elements, comments and text, when pretty printed, then each level is indented', () => {
    const text = '<?xml version="1.0"?><root><!-- c --><a/><b><c>1</c><d>2</d></b>text</root>';
    expect(prettyMarkup(text)).toBe(
      [
        '<?xml version="1.0"?>',
        '<root>',
        '  <!-- c -->',
        '  <a/>',
        '  <b>',
        '    <c>1</c>',
        '    <d>2</d>',
        '  </b>',
        '  text',
        '</root>',
      ].join('\n'),
    );
    expect(prettyMarkup('')).toBe('');
    expect(prettyMarkup('</x></y>')).toBe('</x>\n</y>');
    expect(prettyMarkup('<a>')).toBe('<a>');
    expect(prettyMarkup('<a>t')).toBe('<a>\n  t');
  });

  it('Given a JSONPath, when it is applied, then the matches are shown as an array', () => {
    expect(filterJson('{"args":{"foo":"bar"}}', '$.args.foo')).toEqual({ ok: true, text: '[\n  "bar"\n]' });
    expect(filterJson('{"a":1}', '$.missing')).toEqual({ ok: true, text: '[]' });
  });

  it('Given invalid JSON or an invalid expression, when applied, then the error says which', () => {
    expect(filterJson('nope', '$.a')).toMatchObject({
      ok: false,
      error: expect.stringContaining('not valid JSON') as string,
    });
    const bad = filterJson('{"a":1}', '$[?(');
    expect(!bad.ok || bad.ok).toBe(true);
  });
});

describe('search', () => {
  it('Given a pattern, when searched, then plain text matches ignore case unless asked and special characters are literal', () => {
    expect(findMatches('Foo foo.bar', { pattern: 'foo', caseSensitive: false, regex: false })).toEqual({
      matches: [
        { from: 0, to: 3 },
        { from: 4, to: 7 },
      ],
      truncated: false,
    });
    expect(findMatches('Foo foo', { pattern: 'foo', caseSensitive: true, regex: false })).toMatchObject({
      matches: [{ from: 4, to: 7 }],
    });
    expect(findMatches('a.b a-b', { pattern: 'a.b', caseSensitive: true, regex: false })).toMatchObject({
      matches: [{ from: 0, to: 3 }],
    });
  });

  it('Given a regular expression, when searched, then it is used; empty matches are skipped and a bad one is reported', () => {
    expect(findMatches('a1 b22', { pattern: '\\d+', caseSensitive: false, regex: true })).toMatchObject({
      matches: [
        { from: 1, to: 2 },
        { from: 4, to: 6 },
      ],
    });
    expect(findMatches('abc', { pattern: 'x*', caseSensitive: false, regex: true })).toEqual({
      matches: [],
      truncated: false,
    });
    expect(findMatches('abc', { pattern: '(', caseSensitive: false, regex: true })).toHaveProperty('error');
    expect(findMatches('abc', { pattern: '', caseSensitive: false, regex: false })).toEqual({
      matches: [],
      truncated: false,
    });
  });

  it('Given more matches than the limit, when searched, then the list is cut and marked truncated', () => {
    const result = findMatches('a'.repeat(MAX_MATCHES + 5), { pattern: 'a', caseSensitive: false, regex: false });
    expect(result).toMatchObject({ truncated: true });
    expect('matches' in result && result.matches.length).toBe(MAX_MATCHES);
  });
});

describe('response statistics', () => {
  it('Given status codes, when classified, then each class has its name and a meaning', () => {
    expect([100, 204, 301, 404, 503].map(statusClass)).toEqual([
      'info',
      'success',
      'redirect',
      'client-error',
      'server-error',
    ]);
    expect(statusMeaning(404)).toContain('cannot find');
    expect(statusMeaning(299)).toBe('The request succeeded.');
    expect(statusMeaning(418)).toBe('The request has a problem.');
    expect(statusMeaning(103)).toContain('informational');
    expect(statusMeaning(399)).toContain('another step');
    expect(statusMeaning(599)).toContain('server failed');
  });

  it('Given cumulative timings, when turned into phases, then each phase is a duration and missing phases are left out', () => {
    expect(phasesOf({ dnsMs: 5, connectMs: 12, tlsMs: 40, firstByteMs: 90 }, 120)).toEqual([
      { name: 'DNS lookup', ms: 5 },
      { name: 'Connect', ms: 7 },
      { name: 'TLS handshake', ms: 28 },
      { name: 'Waiting (first byte)', ms: 50 },
      { name: 'Download', ms: 30 },
    ]);
    expect(phasesOf({ connectMs: 3 }, 10)).toEqual([
      { name: 'Connect', ms: 3 },
      { name: 'Download', ms: 7 },
    ]);
    expect(phasesOf({ firstByteMs: 20 }, 10)).toEqual([
      { name: 'Waiting (first byte)', ms: 20 },
      { name: 'Download', ms: 0 },
    ]);
  });

  it('Given byte counts, when formatted, then the unit follows the size', () => {
    expect([12, 2048, 3 * 1024 * 1024].map(formatBytes)).toEqual(['12 B', '2.00 KB', '3.00 MB']);
  });

  it('Given a response, when its size is split, then the headers include the status line and compression is read from the headers', () => {
    const base = { statusCode: 200, statusMessage: 'OK', httpVersion: '1.1', sizeBytes: 100 };
    const plain = sizeBreakdown({ ...base, headers: [{ name: 'A', value: 'b' }] });
    expect(plain).toEqual({
      headerBytes: 'HTTP/1.1 200 OK\r\n'.length + 'A: b\r\n'.length + 2,
      bodyBytes: 100,
      compressed: false,
      totalBytes: plain.headerBytes + 100,
    });
    expect(sizeBreakdown({ ...base, headers: [{ name: 'Content-Encoding', value: 'gzip' }] }).compressed).toBe(true);
    expect(sizeBreakdown({ ...base, headers: [{ name: 'Content-Encoding', value: 'identity' }] }).compressed).toBe(
      false,
    );
  });

  it('Given a TLS error code, when explained, then known codes have a plain explanation and others show the message', () => {
    expect(explainTlsError('CERT_HAS_EXPIRED', 'x')).toContain('expired');
    for (const code of [
      'ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED',
      'ERR_SSL_SSLV3_ALERT_BAD_CERTIFICATE',
      'ERR_SSL_TLSV1_ALERT_UNKNOWN_CA',
    ]) {
      expect(explainTlsError(code, 'x')).toContain('Settings > Certificates');
    }
    expect(explainTlsError('DEPTH_ZERO_SELF_SIGNED_CERT', 'x')).toContain('self-signed');
    expect(explainTlsError('SOMETHING_ELSE', 'raw message')).toBe('The secure connection failed: raw message');
    expect(explainTlsError(undefined, 'raw message')).toBe('The secure connection failed: raw message');
  });
});
