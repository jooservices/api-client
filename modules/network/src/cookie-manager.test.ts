import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { SqliteCookieRepository, networkMigrations } from './adapters/index.js';
import {
  CookieJarService,
  CookieNotFoundError,
  InvalidCookieError,
  MemoryCookieJar,
  cookieFromText,
  formatCookie,
  isDomainAllowed,
  normalizeDomain,
  type CookieProblem,
  type StoredCookie,
} from './index.js';

const NOW = new Date('2026-12-08T10:00:00Z');
const url = (text: string): URL => new URL(text);

const cookie = (extra: Partial<StoredCookie> = {}): StoredCookie => ({
  name: 'sid',
  value: 'abc',
  domain: 'a.test',
  path: '/',
  expires: 'Session',
  httpOnly: false,
  secure: false,
  sameSite: '',
  hostOnly: true,
  ...extra,
});

function problemOf(action: () => unknown): CookieProblem {
  try {
    action();
  } catch (error) {
    if (error instanceof InvalidCookieError) return error.problem;
  }
  throw new Error('An InvalidCookieError was expected.');
}

describe('the cookie jar as a list with changes', () => {
  it('Given a jar that starts with cookies, when listed, then the cookies that have not expired are returned and sent', () => {
    const jar = new MemoryCookieJar(
      () => NOW,
      [cookie(), cookie({ name: 'old', expires: '2026-12-01T00:00:00.000Z' })],
    );
    expect(jar.list().map((entry) => entry.name)).toEqual(['sid']);
    expect(jar.cookieHeader(url('http://a.test/x'))).toBe('sid=abc');
  });

  it('Given responses that set, replace and expire a cookie, when stored, then each change is reported', () => {
    const jar = new MemoryCookieJar(() => NOW);
    const set = jar.store(url('http://a.test/'), ['sid=1; Path=/', 'theme=dark']);
    expect(set.map((change) => [change.type, change.cookie.name])).toEqual([
      ['put', 'sid'],
      ['put', 'theme'],
    ]);
    const gone = jar.store(url('http://a.test/'), ['sid=; Path=/; Max-Age=0']);
    expect(gone).toMatchObject([{ type: 'remove', cookie: { name: 'sid', path: '/' } }]);
    expect(jar.list().map((entry) => entry.name)).toEqual(['theme']);
  });

  it('Given SameSite, when a response sets a cookie, then Strict, Lax and a Secure None cookie are kept and an insecure None cookie is refused', () => {
    const jar = new MemoryCookieJar(() => NOW);
    const changes = jar.store(url('https://a.test/'), [
      'strict=1; SameSite=Strict',
      'lax=1; SameSite=Lax',
      'none=1; SameSite=None; Secure',
      'bad=1; SameSite=None',
    ]);
    expect(changes.map((change) => change.cookie.name)).toEqual(['strict', 'lax', 'none']);
    expect(jar.cookieHeader(url('https://a.test/'))).toBe('strict=1; lax=1; none=1');
  });

  it('Given Secure, HttpOnly, Expires and Path, when requests are made, then each rule decides what is sent', () => {
    const jar = new MemoryCookieJar(() => NOW);
    jar.store(url('https://a.test/'), [
      'tls=1; Secure',
      'later=1; Expires=Wed, 09 Jun 2027 10:18:14 GMT',
      'http=1; HttpOnly',
      'deep=1; Path=/api',
    ]);
    expect(jar.cookieHeader(url('http://a.test/'))).toBe('later=1; http=1');
    expect(jar.cookieHeader(url('https://a.test/api'))).toBe('deep=1; tls=1; later=1; http=1');
  });
});

describe('domains', () => {
  it('Given a domain with spaces, case and a leading dot, when normalized, then a plain lower case host comes back', () => {
    expect(normalizeDomain('  .Example.COM ')).toBe('example.com');
    expect(normalizeDomain('localhost')).toBe('localhost');
  });

  it('Given a domain that is empty, has a path or is too long, when normalized, then it is refused', () => {
    expect(problemOf(() => normalizeDomain(''))).toBe('DOMAIN_INVALID');
    expect(problemOf(() => normalizeDomain('a.test/path'))).toBe('DOMAIN_INVALID');
    expect(problemOf(() => normalizeDomain(`${'a'.repeat(254)}.test`))).toBe('DOMAIN_INVALID');
  });

  it('Given the allowed domains, when a host is asked for, then the domain and its sub-domains are allowed and nothing else', () => {
    const allowed = ['example.com'];
    expect(isDomainAllowed(allowed, 'example.com')).toBe(true);
    expect(isDomainAllowed(allowed, 'API.Example.com')).toBe(true);
    expect(isDomainAllowed(allowed, 'badexample.com')).toBe(false);
    expect(isDomainAllowed([], 'example.com')).toBe(false);
  });
});

describe('the raw form of a cookie', () => {
  it('Given a cookie with every attribute, when formatted and read again, then the same cookie comes back', () => {
    const full = cookie({
      hostOnly: false,
      expires: '2027-06-09T10:18:14.000Z',
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      path: '/app',
    });
    const raw = formatCookie(full);
    expect(raw).toBe(
      'sid=abc; Domain=a.test; Path=/app; Expires=Wed, 09 Jun 2027 10:18:14 GMT; HttpOnly; Secure; SameSite=Lax',
    );
    expect(cookieFromText('a.test', raw, NOW)).toEqual(full);
  });

  it('Given a plain cookie, when formatted, then only the name, the value and the path are written', () => {
    expect(formatCookie(cookie())).toBe('sid=abc; Path=/');
  });

  it('Given text without a name or with another domain, when read, then each is refused with its problem', () => {
    expect(problemOf(() => cookieFromText('a.test', '=x', NOW))).toBe('NO_NAME');
    expect(problemOf(() => cookieFromText('a.test', 'a=b; Domain=b.test', NOW))).toBe('DOMAIN_MISMATCH');
  });
});

async function setup(now: Date = NOW): Promise<{
  readonly service: CookieJarService;
  readonly db: Awaited<ReturnType<typeof createTestDatabase>>;
}> {
  const db = await createTestDatabase([...profileMigrations, ...networkMigrations]);
  for (const id of ['p1', 'p2']) {
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, 'x', 1, '2026-01-01T00:00:00.000Z')",
      )
      .run(id);
  }
  return { service: new CookieJarService(new SqliteCookieRepository(db.connection), () => now), db };
}

describe('the cookie jar service', () => {
  it('Given a response that set a cookie, when the changes are recorded, then the next send starts with it and a later expiry removes it', async () => {
    const { service, db } = await setup();
    service.record('p1', '', [{ type: 'put', cookie: cookie() }]);
    service.record('p1', '', []);
    expect(service.forSend('p1', '')).toEqual([cookie()]);
    service.record('p1', '', [{ type: 'put', cookie: cookie({ value: 'new' }) }]);
    expect(service.forSend('p1', '')).toMatchObject([{ value: 'new' }]);
    service.record('p1', '', [{ type: 'remove', cookie: cookie() }]);
    expect(service.forSend('p1', '')).toEqual([]);
    db.dispose();
  });

  it('Given a cookie with every flag set, when it is stored and read back, then nothing is lost', async () => {
    const { service, db } = await setup();
    const full = cookie({
      hostOnly: false,
      httpOnly: true,
      secure: true,
      sameSite: 'Strict',
      expires: '2027-06-09T10:18:14.000Z',
    });
    service.record('p1', '', [{ type: 'put', cookie: full }]);
    expect(service.forSend('p1', '')).toEqual([full]);
    db.dispose();
  });

  it('Given two scopes and two profiles, when each stores a cookie, then the jars are separate', async () => {
    const { service, db } = await setup();
    service.record('p1', 'ws-1', [{ type: 'put', cookie: cookie({ value: 'one' }) }]);
    service.record('p1', 'ws-2', [{ type: 'put', cookie: cookie({ value: 'two' }) }]);
    service.record('p2', 'ws-1', [{ type: 'put', cookie: cookie({ value: 'other' }) }]);
    expect(service.forSend('p1', 'ws-1')).toMatchObject([{ value: 'one' }]);
    expect(service.forSend('p1', 'ws-2')).toMatchObject([{ value: 'two' }]);
    expect(service.forSend('p2', 'ws-1')).toMatchObject([{ value: 'other' }]);
    expect(service.forSend('p1', '')).toEqual([]);
    db.dispose();
  });

  it('Given cookies of two domains and an expired one, when the manager lists them, then the domains and their cookies are sorted and the expired one is hidden', async () => {
    const { service, db } = await setup();
    service.record('p1', '', [
      { type: 'put', cookie: cookie({ domain: 'b.test', name: 'z' }) },
      { type: 'put', cookie: cookie({ domain: 'a.test', name: 'b' }) },
      { type: 'put', cookie: cookie({ domain: 'a.test', name: 'a', path: '/x' }) },
      { type: 'put', cookie: cookie({ domain: 'a.test', name: 'a' }) },
      { type: 'put', cookie: cookie({ domain: 'c.test', expires: '2026-12-01T00:00:00.000Z' }) },
    ]);
    expect(
      service.domains('p1', '').map(({ domain, cookies }) => [domain, cookies.map((c) => `${c.name}${c.path}`)]),
    ).toEqual([
      ['a.test', ['a/', 'a/x', 'b/']],
      ['b.test', ['z/']],
    ]);
    db.dispose();
  });

  it('Given the manager, when a cookie is added by its raw form, then it is stored for the domain, and editing it replaces the old one', async () => {
    const { service, db } = await setup();
    const added = service.save('p1', '', ' A.test ', 'sid=abc; Path=/; HttpOnly');
    expect(added).toMatchObject({ domain: 'a.test', name: 'sid', httpOnly: true, hostOnly: true });
    service.save('p1', '', 'a.test', 'token=1; Path=/api; Secure', { name: 'sid', path: '/' });
    expect(service.domains('p1', '')).toMatchObject([{ domain: 'a.test', cookies: [{ name: 'token', path: '/api' }] }]);
    db.dispose();
  });

  it('Given a cookie that is not valid or has already expired, when it is saved, then nothing changes and the problem is named', async () => {
    const { service, db } = await setup();
    service.save('p1', '', 'a.test', 'keep=1');
    expect(problemOf(() => service.save('p1', '', 'a.test', '=oops', { name: 'keep', path: '/' }))).toBe('NO_NAME');
    expect(problemOf(() => service.save('p1', '', 'a.test', 'old=1; Expires=Wed, 09 Jun 2021 10:18:14 GMT'))).toBe(
      'ALREADY_EXPIRED',
    );
    expect(problemOf(() => service.save('p1', '', 'bad domain', 'a=b'))).toBe('DOMAIN_INVALID');
    expect(service.forSend('p1', '')).toMatchObject([{ name: 'keep' }]);
    db.dispose();
  });

  it('Given cookies in a domain, when one is deleted and then all of the domain, then each call says what went', async () => {
    const { service, db } = await setup();
    service.save('p1', '', 'a.test', 'one=1');
    service.save('p1', '', 'a.test', 'two=2');
    service.save('p1', '', 'b.test', 'keep=1');
    service.remove('p1', '', 'a.test', { name: 'one', path: '/' });
    expect(() => {
      service.remove('p1', '', 'a.test', { name: 'one', path: '/' });
    }).toThrow(CookieNotFoundError);
    expect(service.removeDomain('p1', '', 'a.test')).toBe(1);
    expect(service.removeDomain('p1', '', 'a.test')).toBe(0);
    expect(service.domains('p1', '')).toMatchObject([{ domain: 'b.test' }]);
    db.dispose();
  });

  it('Given the allowlist, when domains are allowed and removed, then scripts reach only the allowed domains and their sub-domains', async () => {
    const { service, db } = await setup();
    expect(service.scriptsMayAccess('p1', 'api.example.com')).toBe(false);
    expect(service.allow('p1', ' Example.com')).toEqual(['example.com']);
    expect(service.allow('p1', 'example.com')).toEqual(['example.com']);
    expect(service.allow('p1', 'a.test')).toEqual(['a.test', 'example.com']);
    expect(service.scriptsMayAccess('p1', 'api.example.com')).toBe(true);
    expect(service.scriptsMayAccess('p1', 'other.test')).toBe(false);
    expect(service.scriptsMayAccess('p2', 'api.example.com')).toBe(false);
    expect(service.disallow('p1', 'example.com')).toEqual(['a.test']);
    expect(service.disallow('p1', 'example.com')).toEqual(['a.test']);
    expect(service.scriptsMayAccess('p1', 'api.example.com')).toBe(false);
    expect(problemOf(() => service.allow('p1', 'a b'))).toBe('DOMAIN_INVALID');
    db.dispose();
  });

  it('Given a profile that is deleted, when its cookies are read, then they went with it', async () => {
    const { service, db } = await setup();
    service.save('p1', '', 'a.test', 'one=1');
    service.allow('p1', 'a.test');
    db.connection.prepare("DELETE FROM profile WHERE id = 'p1'").run();
    expect(service.forSend('p1', '')).toEqual([]);
    expect(service.allowlist('p1')).toEqual([]);
    db.dispose();
  });

  it('Given a change that fails half way, when it is applied, then none of it is kept', async () => {
    const { service, db } = await setup();
    expect(() => {
      service.record('p1', '', [
        { type: 'put', cookie: cookie() },
        { type: 'put', cookie: cookie({ name: 'two', sameSite: undefined as unknown as string }) },
      ]);
    }).toThrow();
    expect(service.forSend('p1', '')).toEqual([]);
    db.dispose();
  });
});
