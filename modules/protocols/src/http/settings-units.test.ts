import { constants } from 'node:crypto';
import { DEFAULT_HTTP_OPTIONS, type HttpOptions } from '@api-client/execution';
import { describe, expect, it } from 'vitest';
import { nextHop, TooManyRedirectsError, type Hop } from './redirect.js';
import { headersOfHttp2, headersOfRaw, valuesOf } from './response-info.js';
import { tlsOptions } from './tls-options.js';

const hop = (extra: Partial<Hop> = {}): Hop => ({
  url: new URL('http://a.test/start'),
  method: 'GET',
  headers: [],
  ...extra,
});

const options = (extra: Partial<HttpOptions> = {}): HttpOptions => ({ ...DEFAULT_HTTP_OPTIONS, ...extra });

describe('redirect decision', () => {
  it('Given a response that is not a redirect, has no Location or has redirects off, when decided, then there is no next request', () => {
    expect(nextHop(hop(), 200, '/x', options(), 0)).toBeUndefined();
    expect(nextHop(hop(), 300, '/x', options(), 0)).toBeUndefined();
    expect(nextHop(hop(), 302, undefined, options(), 0)).toBeUndefined();
    expect(nextHop(hop(), 302, '/x', options({ followRedirects: false }), 0)).toBeUndefined();
    expect(nextHop(hop(), 302, 'http://[', options(), 0)).toBeUndefined();
  });

  it('Given a relative or absolute Location, when followed, then the target is resolved against the request URL', () => {
    expect(nextHop(hop(), 302, '/next?a=1', options(), 0)?.url.href).toBe('http://a.test/next?a=1');
    expect(nextHop(hop(), 301, 'https://b.test/z', options(), 0)?.url.href).toBe('https://b.test/z');
  });

  it('Given the limit, when it is reached, then the decision throws an error that names it', () => {
    expect(() => nextHop(hop(), 302, '/x', options({ maxRedirects: 2 }), 2)).toThrow(TooManyRedirectsError);
    expect(() => nextHop(hop(), 302, '/x', options({ maxRedirects: 2 }), 1)).not.toThrow();
  });

  it('Given each status and method, when followed, then the method and the body are kept or dropped as the settings say', () => {
    const post = hop({ method: 'POST', body: new Uint8Array([1]) });
    const cases: [number, string, boolean, string, boolean][] = [
      [301, 'POST', false, 'GET', false],
      [302, 'POST', false, 'GET', false],
      [303, 'POST', false, 'GET', false],
      [307, 'POST', false, 'POST', true],
      [308, 'POST', false, 'POST', true],
      [301, 'POST', true, 'POST', true],
      [303, 'POST', true, 'POST', true],
      [301, 'PUT', false, 'PUT', true],
      [303, 'PUT', false, 'GET', false],
      [303, 'HEAD', false, 'HEAD', true],
    ];
    for (const [status, method, original, expectedMethod, keepsBody] of cases) {
      const next = nextHop({ ...post, method }, status, '/n', options({ followOriginalMethod: original }), 0);
      expect(next?.method, `${String(status)} ${method} ${String(original)}`).toBe(expectedMethod);
      expect(next?.body !== undefined, `${String(status)} ${method} body`).toBe(keepsBody);
    }
  });

  it('Given a request without a body, when it is followed, then the next request has none either', () => {
    expect(nextHop(hop({ method: 'PUT' }), 307, '/n', options(), 0)).not.toHaveProperty('body');
  });

  it('Given content headers, when the body is dropped, then they are dropped with it and other headers stay', () => {
    const headers = [
      { name: 'Content-Type', value: 'text/plain' },
      { name: 'transfer-encoding', value: 'chunked' },
      { name: 'X-Keep', value: '1' },
      { name: 'Host', value: 'a.test' },
    ];
    const next = nextHop(
      hop({ method: 'POST', body: new Uint8Array([1]), headers }),
      302,
      '/n',
      options({ removeReferer: true }),
      0,
    );
    expect(next?.headers).toEqual([{ name: 'X-Keep', value: '1' }]);
  });

  it('Given Authorization and Cookie headers, when the redirect crosses hosts, then they are dropped unless the setting keeps Authorization', () => {
    const headers = [
      { name: 'Authorization', value: 'x' },
      { name: 'Cookie', value: 'a=b' },
    ];
    const names = (next: Hop | undefined): string[] => (next?.headers ?? []).map((header) => header.name);
    expect(names(nextHop(hop({ headers }), 302, 'http://other.test/', options({ removeReferer: true }), 0))).toEqual(
      [],
    );
    expect(
      names(
        nextHop(
          hop({ headers }),
          302,
          'http://other.test/',
          options({ removeReferer: true, followAuthorization: true }),
          0,
        ),
      ),
    ).toEqual(['Authorization']);
    expect(names(nextHop(hop({ headers }), 302, '/same', options({ removeReferer: true }), 0))).toEqual([
      'Authorization',
      'Cookie',
    ]);
  });

  it('Given a Referer rule, when followed, then the previous URL is sent without credentials and fragment, or no Referer at all', () => {
    const from = hop({
      url: new URL('http://u:p@a.test/start?q=1#frag'),
      headers: [{ name: 'referer', value: 'old' }],
    });
    expect(nextHop(from, 302, '/n', options(), 0)?.headers).toEqual([
      { name: 'Referer', value: 'http://a.test/start?q=1' },
    ]);
    expect(nextHop(from, 302, '/n', options({ removeReferer: true }), 0)?.headers).toEqual([]);
  });
});

describe('TLS options', () => {
  it('Given nothing to change, when mapped, then no option is returned', () => {
    expect(tlsOptions(undefined, options())).toEqual({});
    expect(tlsOptions(true, options())).toEqual({});
  });

  it('Given verification off, protocols disabled, cipher suites and the server order, when mapped, then each becomes its option', () => {
    expect(tlsOptions(false, options())).toEqual({ rejectUnauthorized: false });
    expect(tlsOptions(undefined, options({ disabledTlsProtocols: ['TLSv1', 'TLSv1.1'] }))).toEqual({
      secureOptions: constants.SSL_OP_NO_TLSv1 | constants.SSL_OP_NO_TLSv1_1,
    });
    expect(tlsOptions(undefined, options({ disabledTlsProtocols: ['TLSv1.2', 'TLSv1.3'] }))).toEqual({
      secureOptions: constants.SSL_OP_NO_TLSv1_2 | constants.SSL_OP_NO_TLSv1_3,
    });
    expect(tlsOptions(undefined, options({ serverCipherOrder: true }))).toEqual({
      secureOptions: constants.SSL_OP_CIPHER_SERVER_PREFERENCE,
    });
    expect(tlsOptions(undefined, options({ cipherSuites: ['A', 'B'] }))).toEqual({ ciphers: 'A:B' });
  });
});

describe('response header helpers', () => {
  it('Given raw HTTP/1 headers, when listed, then pairs keep their order and case', () => {
    expect(headersOfRaw(['A', '1', 'a', '2'])).toEqual([
      { name: 'A', value: '1' },
      { name: 'a', value: '2' },
    ]);
  });

  it('Given HTTP/2 headers, when listed, then pseudo-headers are left out and lists are repeated', () => {
    expect(
      headersOfHttp2({ ':status': 200, 'set-cookie': ['a=1', 'b=2'], 'content-length': 3, empty: undefined }),
    ).toEqual([
      { name: 'set-cookie', value: 'a=1' },
      { name: 'set-cookie', value: 'b=2' },
      { name: 'content-length', value: '3' },
      { name: 'empty', value: '' },
    ]);
  });

  it('Given headers, when the values of one name are read, then every one comes back in order, whatever the case', () => {
    const headers = [
      { name: 'Set-Cookie', value: 'a' },
      { name: 'X', value: 'x' },
      { name: 'set-cookie', value: 'b' },
    ];
    expect(valuesOf(headers, 'set-cookie')).toEqual(['a', 'b']);
  });
});
