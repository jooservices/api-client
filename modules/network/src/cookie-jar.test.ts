import { describe, expect, it } from 'vitest';
import { MemoryCookieJar } from './index.js';

const NOW = new Date('2026-11-29T10:00:00Z');
const jar = (): MemoryCookieJar => new MemoryCookieJar(() => NOW);
const url = (text: string): URL => new URL(text);

describe('memory cookie jar', () => {
  it('Given a cookie set by a response, when the same host is requested, then the Cookie header carries it', () => {
    const cookies = jar();
    cookies.store(url('http://a.test/x/y'), ['session=abc; Path=/', 'theme=dark']);
    expect(cookies.cookieHeader(url('http://a.test/other'))).toBe('session=abc');
    expect(cookies.cookieHeader(url('http://a.test/x/z'))).toBe('theme=dark; session=abc');
  });

  it('Given no stored cookie for a host, when it is requested, then there is no header', () => {
    expect(jar().cookieHeader(url('http://a.test/'))).toBeUndefined();
  });

  it('Given a cookie of one host, when another host is requested, then it is not sent; a Domain cookie reaches the sub-domains', () => {
    const cookies = jar();
    cookies.store(url('http://a.test/'), ['host=only']);
    cookies.store(url('http://www.a.test/'), ['wide=1; Domain=a.test']);
    expect(cookies.cookieHeader(url('http://b.test/'))).toBeUndefined();
    expect(cookies.cookieHeader(url('http://api.a.test/'))).toBe('wide=1');
    expect(cookies.cookieHeader(url('http://a.test/'))).toBe('host=only; wide=1');
  });

  it('Given a Domain that does not cover the host that set it, when stored, then the cookie is refused', () => {
    const cookies = jar();
    cookies.store(url('http://a.test/'), ['evil=1; Domain=other.test']);
    expect(cookies.cookieHeader(url('http://other.test/'))).toBeUndefined();
  });

  it('Given a Path, when another path is requested, then the cookie is not sent', () => {
    const cookies = jar();
    cookies.store(url('http://a.test/'), ['p=1; Path=/api']);
    expect(cookies.cookieHeader(url('http://a.test/apiary'))).toBeUndefined();
    expect(cookies.cookieHeader(url('http://a.test/api/v1'))).toBe('p=1');
    cookies.store(url('http://a.test/'), ['slash=1; Path=/dir/']);
    expect(cookies.cookieHeader(url('http://a.test/dir/x'))).toBe('slash=1');
  });

  it('Given a Secure cookie, when http and https are requested, then only https gets it', () => {
    const cookies = jar();
    cookies.store(url('https://a.test/'), ['s=1; Secure']);
    expect(cookies.cookieHeader(url('http://a.test/'))).toBeUndefined();
    expect(cookies.cookieHeader(url('https://a.test/'))).toBe('s=1');
  });

  it('Given a cookie set again, when stored, then it replaces the old value; an expired one removes it', () => {
    const cookies = jar();
    cookies.store(url('http://a.test/'), ['k=1']);
    cookies.store(url('http://a.test/'), ['k=2']);
    expect(cookies.cookieHeader(url('http://a.test/'))).toBe('k=2');
    cookies.store(url('http://a.test/'), ['k=gone; Max-Age=0']);
    expect(cookies.cookieHeader(url('http://a.test/'))).toBeUndefined();
  });

  it('Given a cookie that expires later, when time passes, then it stops being sent', () => {
    let time = NOW;
    const cookies = new MemoryCookieJar(() => time);
    cookies.store(url('http://a.test/'), ['t=1; Max-Age=60']);
    expect(cookies.cookieHeader(url('http://a.test/'))).toBe('t=1');
    time = new Date(NOW.getTime() + 61_000);
    expect(cookies.cookieHeader(url('http://a.test/'))).toBeUndefined();
  });

  it('Given a line that is not a cookie, when stored, then it is ignored; the default clock works', () => {
    const cookies = new MemoryCookieJar();
    cookies.store(url('http://a.test/'), ['=nothing', 'real=1']);
    expect(cookies.cookieHeader(url('http://a.test/'))).toBe('real=1');
  });
});
