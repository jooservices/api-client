import { describe, expect, it } from 'vitest';
import { cookiesOfResponse, defaultCookiePath, parseSetCookie } from './index.js';

const defaults = { host: 'api.example.com', path: '/v1/items/list' };
const now = new Date('2026-11-28T10:00:00Z');

describe('Set-Cookie', () => {
  it('Given a cookie with every attribute, when parsed, then name, value, domain, path, expiry and flags are read', () => {
    expect(
      parseSetCookie(
        'sid=abc=1; Domain=.example.com; Path=/app; Expires=Wed, 09 Jun 2027 10:18:14 GMT; HttpOnly; Secure; SameSite=lax',
        defaults,
        now,
      ),
    ).toEqual({
      name: 'sid',
      value: 'abc=1',
      domain: 'example.com',
      path: '/app',
      expires: '2027-06-09T10:18:14.000Z',
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
    });
  });

  it('Given a cookie without attributes, when parsed, then the host, the request directory and a session expiry are used', () => {
    expect(parseSetCookie('a=b', defaults, now)).toMatchObject({
      domain: 'api.example.com',
      path: '/v1/items',
      expires: 'Session',
      httpOnly: false,
      secure: false,
      sameSite: '',
    });
  });

  it('Given Max-Age and Expires, when parsed, then Max-Age wins; a bad Expires or Max-Age leaves a session cookie', () => {
    expect(parseSetCookie('a=b; Max-Age=60; Expires=Wed, 09 Jun 2027 10:18:14 GMT', defaults, now)?.expires).toBe(
      '2026-11-28T10:01:00.000Z',
    );
    expect(parseSetCookie('a=b; Expires=never', defaults, now)?.expires).toBe('Session');
    expect(parseSetCookie('a=b; Max-Age=soon', defaults, now)?.expires).toBe('Session');
  });

  it('Given unusual attributes, when parsed, then a relative path falls back and an unknown SameSite is empty', () => {
    expect(parseSetCookie('a=b; Path=relative; SameSite=weird; Domain=', defaults, now)).toMatchObject({
      path: '/v1/items',
      sameSite: '',
      domain: 'api.example.com',
    });
  });

  it('Given a line without a name or without an equals sign, when parsed, then it is not a cookie', () => {
    expect(parseSetCookie('=value', defaults, now)).toBeUndefined();
    expect(parseSetCookie('novalue', defaults, now)).toBeUndefined();
    expect(parseSetCookie('', defaults, now)).toBeUndefined();
  });

  it('Given an attribute without a value, when parsed, then it counts as a flag', () => {
    expect(parseSetCookie('a=b; httponly; Secure', defaults, now)).toMatchObject({ httpOnly: true, secure: true });
  });

  it('Given request paths, when the default cookie path is computed, then it is the directory of the path', () => {
    expect(defaultCookiePath('/')).toBe('/');
    expect(defaultCookiePath('/one')).toBe('/');
    expect(defaultCookiePath('/a/b')).toBe('/a');
    expect(defaultCookiePath('relative')).toBe('/');
  });

  it('Given response headers, when the cookies are read, then every Set-Cookie header counts in order and others are ignored', () => {
    const headers = [
      { name: 'Content-Type', value: 'text/plain' },
      { name: 'set-cookie', value: 'a=1' },
      { name: 'Set-Cookie', value: 'b=2; Secure' },
      { name: 'Set-Cookie', value: '=broken' },
    ];
    expect(cookiesOfResponse(headers, defaults, now).map((cookie) => cookie.name)).toEqual(['a', 'b']);
  });
});
