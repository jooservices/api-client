import { generateDataKey } from '@api-client/crypto';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { SqliteProxyCredentialRepository, networkMigrations } from './adapters/index.js';
import {
  InvalidProxyPasswordError,
  ProxyCredentials,
  ProxyPolicy,
  bypassMatches,
  parseProxyAddress,
  parseSystemResult,
  proxyPolicyData,
  type ProxyPolicyData,
  type ProxyServer,
} from './index.js';

const url = (text: string): URL => new URL(text);

const SERVER: ProxyServer = { type: 'http', host: 'proxy.test', port: 8080 };

describe('the bypass list', () => {
  it('Given a list with exact hosts and wildcards, when a URL is checked, then only the hosts it names match', () => {
    const list = 'localhost, *.internal.test ,api-*.test';
    expect(bypassMatches(list, url('http://localhost/'))).toBe(true);
    expect(bypassMatches(list, url('https://a.internal.test/x'))).toBe(true);
    expect(bypassMatches(list, url('https://api-eu.test/'))).toBe(true);
    expect(bypassMatches(list, url('https://internal.test/'))).toBe(false);
    expect(bypassMatches(list, url('https://localhost.example/'))).toBe(false);
  });

  it('Given host names in another case and an empty list, when they are checked, then the case is ignored and nothing matches an empty list', () => {
    expect(bypassMatches('LocalHost', url('http://LOCALHOST/'))).toBe(true);
    expect(bypassMatches('', url('http://localhost/'))).toBe(false);
    expect(bypassMatches(' , ,', url('http://localhost/'))).toBe(false);
  });

  it('Given an entry with a port, when URLs are checked, then it matches that port only, written or implied by the scheme', () => {
    expect(bypassMatches('svc.test:8443', url('https://svc.test:8443/'))).toBe(true);
    expect(bypassMatches('svc.test:8443', url('https://svc.test/'))).toBe(false);
    expect(bypassMatches('svc.test:443', url('https://svc.test/'))).toBe(true);
    expect(bypassMatches('svc.test:80', url('http://svc.test/'))).toBe(true);
  });

  it('Given characters that mean something in a pattern, when they are written in an entry, then they are taken literally', () => {
    expect(bypassMatches('a.b', url('http://aXb/'))).toBe(false);
    expect(bypassMatches('a.b', url('http://a.b/'))).toBe(true);
    expect(bypassMatches('[::1]', url('http://[::1]/'))).toBe(false);
    expect(bypassMatches('::1', url('http://[::1]/'))).toBe(true);
  });
});

describe('the address of a proxy', () => {
  it('Given host and port, a URL or a URL with credentials, when it is read, then the type, host, port and credentials come out', () => {
    expect(parseProxyAddress('proxy.test:3128')).toEqual({ type: 'http', host: 'proxy.test', port: 3128 });
    expect(parseProxyAddress('http://proxy.test')).toEqual({ type: 'http', host: 'proxy.test', port: 80 });
    expect(parseProxyAddress('http://ann:p%40ss@proxy.test:8080')).toEqual({
      type: 'http',
      host: 'proxy.test',
      port: 8080,
      username: 'ann',
      password: 'p@ss',
    });
    expect(parseProxyAddress('http://ann@proxy.test:8080')).toEqual({
      type: 'http',
      host: 'proxy.test',
      port: 8080,
      username: 'ann',
    });
  });

  it('Given the SOCKS schemes, when they are read, then the version is kept and the default port is 1080', () => {
    expect(parseProxyAddress('socks5://s.test')).toEqual({ type: 'socks5', host: 's.test', port: 1080 });
    expect(parseProxyAddress('socks5h://s.test:9')).toEqual({ type: 'socks5', host: 's.test', port: 9 });
    expect(parseProxyAddress('socks://s.test:9')).toEqual({ type: 'socks5', host: 's.test', port: 9 });
    expect(parseProxyAddress('socks4://s.test:9')).toEqual({ type: 'socks4', host: 's.test', port: 9 });
  });

  it('Given an address that cannot be spoken, when it is read, then there is no proxy', () => {
    expect(parseProxyAddress('https://proxy.test:8080')).toBeUndefined();
    expect(parseProxyAddress('ftp://proxy.test')).toBeUndefined();
    expect(parseProxyAddress('http://')).toBeUndefined();
    expect(parseProxyAddress('socks5://:1080')).toBeUndefined();
    expect(parseProxyAddress('')).toBeUndefined();
  });

  it('Given the answer of a proxy auto-config script, when it is read, then the first entry decides', () => {
    expect(parseSystemResult('PROXY p.test:3128; DIRECT')).toEqual({ type: 'http', host: 'p.test', port: 3128 });
    expect(parseSystemResult('proxy p.test:3128')).toEqual({ type: 'http', host: 'p.test', port: 3128 });
    expect(parseSystemResult('HTTP p.test:3128')).toEqual({ type: 'http', host: 'p.test', port: 3128 });
    expect(parseSystemResult('SOCKS s.test:1081')).toEqual({ type: 'socks4', host: 's.test', port: 1081 });
    expect(parseSystemResult('SOCKS4 s.test:1081')).toEqual({ type: 'socks4', host: 's.test', port: 1081 });
    expect(parseSystemResult('SOCKS5 s.test:1081')).toEqual({ type: 'socks5', host: 's.test', port: 1081 });
  });

  it('Given an answer that names no proxy, when it is read, then the request goes direct', () => {
    expect(parseSystemResult('DIRECT')).toBeUndefined();
    expect(parseSystemResult('')).toBeUndefined();
    expect(parseSystemResult('HTTPS secure.test:443')).toBeUndefined();
    expect(parseSystemResult('PROXY')).toBeUndefined();
    expect(parseSystemResult('DIRECT; PROXY p.test:1')).toBeUndefined();
  });
});

describe('the proxy of a URL', () => {
  const custom = (extra: Partial<NonNullable<ProxyPolicyData['custom']>> = {}): ProxyPolicyData => ({
    custom: { forHttp: true, forHttps: true, bypass: '', server: SERVER, ...extra },
  });

  it('Given a custom proxy for HTTP and HTTPS, when URLs are asked, then both use it and other schemes do not', () => {
    const policy = new ProxyPolicy(custom());
    expect(policy.forUrl(url('http://a.test/'))).toEqual(SERVER);
    expect(policy.forUrl(url('https://a.test/'))).toEqual(SERVER);
    expect(policy.forUrl(url('ws://a.test/'))).toBeUndefined();
  });

  it('Given a custom proxy for one scheme, when URLs are asked, then the other scheme goes direct', () => {
    expect(new ProxyPolicy(custom({ forHttps: false })).forUrl(url('https://a.test/'))).toBeUndefined();
    expect(new ProxyPolicy(custom({ forHttps: false })).forUrl(url('http://a.test/'))).toEqual(SERVER);
    expect(new ProxyPolicy(custom({ forHttp: false })).forUrl(url('http://a.test/'))).toBeUndefined();
  });

  it('Given a bypass list, when a bypassed host is asked, then it goes direct and the others do not', () => {
    const policy = new ProxyPolicy(custom({ bypass: 'localhost, *.corp.test' }));
    expect(policy.forUrl(url('http://localhost:3000/'))).toBeUndefined();
    expect(policy.forUrl(url('https://x.corp.test/'))).toBeUndefined();
    expect(policy.forUrl(url('https://x.test/'))).toEqual(SERVER);
  });

  it('Given proxy variables, when URLs are asked, then HTTP_PROXY serves http and HTTPS_PROXY serves https', () => {
    const policy = new ProxyPolicy({
      environment: { httpProxy: 'http://plain.test:3128', httpsProxy: 'secure.test:3129' },
    });
    expect(policy.forUrl(url('http://a.test/'))).toEqual({ type: 'http', host: 'plain.test', port: 3128 });
    expect(policy.forUrl(url('https://a.test/'))).toEqual({ type: 'http', host: 'secure.test', port: 3129 });
  });

  it('Given NO_PROXY, when URLs are asked, then the hosts and their subdomains go direct as the tools of the command line do', () => {
    const policy = new ProxyPolicy({
      environment: {
        httpProxy: 'p.test:1',
        httpsProxy: 'p.test:1',
        noProxy: 'localhost,.corp.test,api.test,10.0.*,x.test:8443',
      },
    });
    expect(policy.forUrl(url('http://localhost/'))).toBeUndefined();
    expect(policy.forUrl(url('http://a.corp.test/'))).toBeUndefined();
    expect(policy.forUrl(url('http://api.test/'))).toBeUndefined();
    expect(policy.forUrl(url('http://v2.api.test/'))).toBeUndefined();
    expect(policy.forUrl(url('http://10.0.4.5/'))).toBeUndefined();
    expect(policy.forUrl(url('https://x.test:8443/'))).toBeUndefined();
    expect(policy.forUrl(url('https://x.test/'))?.host).toBe('p.test');
    expect(policy.forUrl(url('http://corp.test/'))?.host).toBe('p.test');
  });

  it('Given NO_PROXY with a lone star, when any URL is asked, then every host goes direct', () => {
    const policy = new ProxyPolicy({ environment: { httpProxy: 'p.test:1', noProxy: '*' } });
    expect(policy.forUrl(url('http://anything.test/'))).toBeUndefined();
  });

  it('Given no variable for the scheme or one that cannot be read, when a URL is asked, then the environment has no opinion', () => {
    const system = { origin: 'https://a.test', result: 'PROXY sys.test:9' };
    expect(new ProxyPolicy({ environment: { httpProxy: 'p.test:1' }, system }).forUrl(url('https://a.test/'))).toEqual({
      type: 'http',
      host: 'sys.test',
      port: 9,
    });
    expect(
      new ProxyPolicy({ environment: { httpsProxy: 'https://tls.test:1' }, system }).forUrl(url('https://a.test/')),
    ).toEqual({ type: 'http', host: 'sys.test', port: 9 });
    expect(new ProxyPolicy({ environment: { httpsProxy: 'p.test:1' } }).forUrl(url('http://a.test/'))).toBeUndefined();
  });

  it('Given an environment that bypasses a host, when the system has an answer for it, then the bypass wins', () => {
    const policy = new ProxyPolicy({
      environment: { httpProxy: 'p.test:1', noProxy: 'a.test' },
      system: { origin: 'http://a.test', result: 'PROXY sys.test:9' },
    });
    expect(policy.forUrl(url('http://a.test/'))).toBeUndefined();
  });

  it('Given the system answer of the first URL, when URLs are asked, then it serves that origin only', () => {
    const policy = new ProxyPolicy({ system: { origin: 'https://a.test', result: 'PROXY sys.test:9; DIRECT' } });
    expect(policy.forUrl(url('https://a.test/path'))).toEqual({ type: 'http', host: 'sys.test', port: 9 });
    expect(policy.forUrl(url('https://b.test/'))).toBeUndefined();
    expect(
      new ProxyPolicy({ system: { origin: 'https://a.test', result: 'DIRECT' } }).forUrl(url('https://a.test/')),
    ).toBeUndefined();
  });

  it('Given a custom proxy, variables and the system, when a URL is asked, then the custom proxy decides alone', () => {
    const policy = new ProxyPolicy({
      ...custom({ forHttp: false }),
      environment: { httpProxy: 'env.test:1' },
      system: { origin: 'http://a.test', result: 'PROXY sys.test:9' },
    });
    expect(policy.forUrl(url('http://a.test/'))).toBeUndefined();
  });

  it('Given an empty policy, when a URL is asked, then it goes direct', () => {
    expect(new ProxyPolicy({}).forUrl(url('http://a.test/'))).toBeUndefined();
  });
});

describe('the policy of a send', () => {
  const ON = {
    'proxy.useSystem': true,
    'proxy.useEnvironment': true,
    'proxy.customEnabled': true,
    'proxy.forHttp': true,
    'proxy.forHttps': false,
    'proxy.type': 'socks5',
    'proxy.host': ' proxy.test ',
    'proxy.port': 1080,
    'proxy.authEnabled': true,
    'proxy.username': 'ann',
    'proxy.bypass': 'localhost',
  };

  it('Given a custom proxy with authentication and a stored password, when the policy is made, then the server carries them', () => {
    expect(proxyPolicyData({ values: ON, password: 'pw', environment: {} })).toEqual({
      custom: {
        forHttp: true,
        forHttps: false,
        bypass: 'localhost',
        server: { type: 'socks5', host: 'proxy.test', port: 1080, username: 'ann', password: 'pw' },
      },
    });
  });

  it('Given authentication off, a blank user name or no stored password, when the policy is made, then the credentials are left out', () => {
    const server = (values: Record<string, boolean | number | string>, password: string | undefined): unknown =>
      proxyPolicyData({ values: { ...ON, ...values }, password, environment: {} })?.custom?.server;
    expect(server({ 'proxy.authEnabled': false }, 'pw')).toEqual({ type: 'socks5', host: 'proxy.test', port: 1080 });
    expect(server({ 'proxy.username': '  ' }, 'pw')).toEqual({ type: 'socks5', host: 'proxy.test', port: 1080 });
    expect(server({}, undefined)).toEqual({ type: 'socks5', host: 'proxy.test', port: 1080, username: 'ann' });
  });

  it('Given the custom proxy off or without a server, when the policy is made, then there is no custom proxy', () => {
    expect(
      proxyPolicyData({ values: { ...ON, 'proxy.customEnabled': false }, password: 'pw', environment: {} }),
    ).toBeUndefined();
    expect(proxyPolicyData({ values: { ...ON, 'proxy.host': ' ' }, password: 'pw', environment: {} })).toBeUndefined();
    expect(proxyPolicyData({ values: {}, password: undefined, environment: {} })).toBeUndefined();
  });

  it('Given proxy variables in either case, when the option is on, then they are read, upper case first, and blank ones are ignored', () => {
    const values = { 'proxy.useEnvironment': true };
    expect(
      proxyPolicyData({
        values,
        password: undefined,
        environment: {
          http_proxy: ' h.test:1 ',
          HTTPS_PROXY: 's.test:2',
          https_proxy: 'no.test:3',
          NO_PROXY: ' ',
          no_proxy: 'a.test',
        },
      }),
    ).toEqual({ environment: { httpProxy: 'h.test:1', httpsProxy: 's.test:2', noProxy: 'a.test' } });
    expect(proxyPolicyData({ values, password: undefined, environment: { HTTP_PROXY: 'h.test:1' } })).toEqual({
      environment: { httpProxy: 'h.test:1' },
    });
    expect(proxyPolicyData({ values, password: undefined, environment: { HTTPS_PROXY: 's.test:2' } })).toEqual({
      environment: { httpsProxy: 's.test:2' },
    });
    expect(proxyPolicyData({ values, password: undefined, environment: { NO_PROXY: 'a.test' } })).toBeUndefined();
    expect(proxyPolicyData({ values, password: undefined, environment: { HTTP_PROXY: '' } })).toBeUndefined();
  });

  it('Given the environment option off, when the policy is made, then the variables are ignored', () => {
    expect(
      proxyPolicyData({
        values: { 'proxy.useEnvironment': false },
        password: undefined,
        environment: { HTTP_PROXY: 'h.test:1' },
      }),
    ).toBeUndefined();
  });

  it('Given the system answer, when the option is on or off, then it is kept or dropped', () => {
    const system = { origin: 'http://a.test', result: 'DIRECT' };
    expect(
      proxyPolicyData({ values: { 'proxy.useSystem': true }, password: undefined, environment: {}, system }),
    ).toEqual({ system });
    expect(
      proxyPolicyData({ values: { 'proxy.useSystem': false }, password: undefined, environment: {}, system }),
    ).toBeUndefined();
    expect(
      proxyPolicyData({ values: { 'proxy.useSystem': true }, password: undefined, environment: {} }),
    ).toBeUndefined();
  });

  it('Given all three, when the policy is made, then it holds all three', () => {
    const system = { origin: 'http://a.test', result: 'DIRECT' };
    const data = proxyPolicyData({ values: ON, password: undefined, environment: { HTTP_PROXY: 'h.test:1' }, system });
    expect(Object.keys(data ?? {}).sort()).toEqual(['custom', 'environment', 'system']);
  });
});

describe('the proxy password', () => {
  async function rig(): Promise<{
    readonly service: ProxyCredentials;
    readonly repository: SqliteProxyCredentialRepository;
    readonly rows: () => { id: string; profile_id: string; password: string }[];
    readonly overwrite: (profileId: string, ciphertext: string) => void;
    readonly dispose: () => void;
  }> {
    const db = await createTestDatabase([...profileMigrations, ...networkMigrations]);
    for (const id of ['p1', 'p2']) {
      db.connection
        .prepare(
          "INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, 'x', 1, '2026-01-01T00:00:00.000Z')",
        )
        .run(id);
    }
    const keys = new Map([
      ['p1', generateDataKey()],
      ['p2', generateDataKey()],
    ]);
    let next = 0;
    const repository = new SqliteProxyCredentialRepository(
      db.connection,
      (profileId) => keys.get(profileId) as Uint8Array,
      { next: () => `r${String((next += 1))}` },
    );
    return {
      service: new ProxyCredentials(repository),
      repository,
      rows: () =>
        db.connection.prepare('SELECT id, profile_id, password FROM proxy_credential ORDER BY id').all() as {
          id: string;
          profile_id: string;
          password: string;
        }[],
      overwrite: (profileId, ciphertext) => {
        db.connection
          .prepare('UPDATE proxy_credential SET password = ? WHERE profile_id = ?')
          .run(ciphertext, profileId);
      },
      dispose: () => {
        db.dispose();
      },
    };
  }

  it('Given a stored password, when it is read, then it comes back, and the database never holds it in clear', async () => {
    const r = await rig();
    expect(r.service.has('p1')).toBe(false);
    expect(r.service.password('p1')).toBeUndefined();
    r.service.set('p1', 'hunter2');
    expect(r.service.has('p1')).toBe(true);
    expect(r.service.password('p1')).toBe('hunter2');
    expect(JSON.stringify(r.rows())).not.toContain('hunter2');
    r.dispose();
  });

  it('Given a password that is replaced, when it is read, then the new one comes back from the same row', async () => {
    const r = await rig();
    r.service.set('p1', 'one');
    r.service.set('p1', 'two');
    expect(r.service.password('p1')).toBe('two');
    expect(r.rows().map((row) => row.id)).toEqual(['r1']);
    r.dispose();
  });

  it('Given two profiles, when one clears its password, then the other keeps its own', async () => {
    const r = await rig();
    r.service.set('p1', 'one');
    r.service.set('p2', 'two');
    r.service.clear('p1');
    r.service.clear('p1');
    expect(r.service.has('p1')).toBe(false);
    expect(r.service.password('p2')).toBe('two');
    r.dispose();
  });

  it('Given the ciphertext of one profile copied onto another, when it is read, then it is refused', async () => {
    const r = await rig();
    r.service.set('p1', 'one');
    r.service.set('p2', 'two');
    const copied = r.rows().find((row) => row.profile_id === 'p1')?.password ?? '';
    r.overwrite('p2', copied);
    expect(() => r.service.password('p2')).toThrow();
    r.dispose();
  });

  it('Given an empty or too long password, when it is set, then it is refused and nothing is stored', async () => {
    const r = await rig();
    expect(() => {
      r.service.set('p1', '');
    }).toThrow(InvalidProxyPasswordError);
    expect(() => {
      r.service.set('p1', 'x'.repeat(1025));
    }).toThrow(InvalidProxyPasswordError);
    r.service.set('p1', 'x'.repeat(1024));
    expect(r.service.has('p1')).toBe(true);
    r.dispose();
  });
});
