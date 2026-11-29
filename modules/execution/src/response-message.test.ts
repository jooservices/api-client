import { describe, expect, it } from 'vitest';
import { headerExplanation, headersAsText, rawHttpMessage, suggestedFileName } from './index.js';

const headers = [
  { name: 'Content-Type', value: 'application/json' },
  { name: 'X-Request-Id', value: 'abc' },
];

describe('raw HTTP message', () => {
  it('Given a response, when serialized, then it has the status line, the headers, a blank line and the body with CRLF line ends', () => {
    expect(rawHttpMessage({ httpVersion: '1.1', statusCode: 200, statusMessage: 'OK' }, headers, '{"a":1}')).toBe(
      'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nX-Request-Id: abc\r\n\r\n{"a":1}',
    );
  });

  it('Given a status without a message and no headers, when serialized, then the status line has no trailing space', () => {
    expect(rawHttpMessage({ httpVersion: '2', statusCode: 204, statusMessage: '' }, [], '')).toBe('HTTP/2 204\r\n\r\n');
  });

  it('Given headers, when written as text, then each is one line of "Name: value"', () => {
    expect(headersAsText(headers)).toBe('Content-Type: application/json\nX-Request-Id: abc');
    expect(headersAsText([])).toBe('');
  });
});

describe('header explanations', () => {
  it('Given a common header in any letter case, when explained, then a sentence is returned', () => {
    expect(headerExplanation('Content-Type')).toContain('media type');
    expect(headerExplanation(' ETAG ')).toContain('version');
  });

  it('Given a header that is not common, when explained, then there is no explanation', () => {
    expect(headerExplanation('X-Custom')).toBeUndefined();
  });
});

describe('suggested file name', () => {
  it('Given known media types, when named, then the extension fits and parameters are ignored', () => {
    expect(suggestedFileName('application/json; charset=utf-8')).toBe('response.json');
    expect(suggestedFileName('IMAGE/PNG')).toBe('response.png');
    expect(suggestedFileName('text/html')).toBe('response.html');
  });

  it('Given a structured suffix, when named, then JSON and XML are recognised', () => {
    expect(suggestedFileName('application/problem+json')).toBe('response.json');
    expect(suggestedFileName('application/atom+xml')).toBe('response.xml');
  });

  it('Given an unknown or missing media type, when named, then there is no extension', () => {
    expect(suggestedFileName('application/octet-stream')).toBe('response');
    expect(suggestedFileName(undefined)).toBe('response');
  });
});
