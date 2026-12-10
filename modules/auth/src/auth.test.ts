import { describe, expect, it } from 'vitest';
import {
  AUTH_TYPES,
  AuthError,
  AuthRegistry,
  AuthService,
  COLLECTION_AUTH_TYPES,
  INHERIT_CONFIG,
  MASK,
  NO_AUTH_CONFIG,
  apiKeyStrategy,
  authorize,
  authorizeQuery,
  basicStrategy,
  bearerStrategy,
  checkFields,
  defaultAuthRegistry,
  inherits,
  parseAuthConfig,
  previewHeaders,
  resolveInheritance,
  type AuthConfig,
  type AuthStore,
  type AuthStrategy,
} from './index.js';
import { describeAuthContract } from './contract/auth.contract.js';

const CONTEXT = { now: new Date('2026-01-01T00:00:00.000Z'), nonce: 'n' };
const bearer = (token: string): AuthConfig => ({ type: 'bearer', fields: { token } });

class MemoryStore implements AuthStore {
  public readonly rows = new Map<string, { workspaceId: string; config: AuthConfig }>();
  public find(ownerId: string): AuthConfig | undefined {
    return this.rows.get(ownerId)?.config;
  }
  public save(ownerId: string, workspaceId: string, config: AuthConfig): void {
    this.rows.set(ownerId, { workspaceId, config });
  }
  public remove(ownerId: string): void {
    this.rows.delete(ownerId);
  }
}

const registry = (): AuthRegistry => defaultAuthRegistry();

describeAuthContract(registry(), bearerStrategy, { valid: { token: 'tok-123' } });
describeAuthContract(registry(), basicStrategy, { valid: { username: 'user', password: 'pass' } });
describeAuthContract(registry(), apiKeyStrategy, { valid: { key: 'X-Key', value: 'k1', in: 'header' } });

const apiKey = (fields: Record<string, string>): AuthConfig => ({ type: 'apikey', fields });

describe('Basic Auth', () => {
  it('Given a username and a password, then Authorization carries Basic base64(username:password)', () => {
    const config: AuthConfig = { type: 'basic', fields: { username: 'user', password: 'pass' } };
    expect(authorize(registry(), config, CONTEXT)).toEqual([{ name: 'Authorization', value: 'Basic dXNlcjpwYXNz' }]);
  });

  it('Given non-ASCII text and empty fields, then the text is encoded as UTF-8 and a missing field is empty', () => {
    const utf8: AuthConfig = { type: 'basic', fields: { username: 'é', password: 'ü' } };
    expect(authorize(registry(), utf8, CONTEXT)[0]?.value).toBe(`Basic ${Buffer.from('é:ü').toString('base64')}`);
    expect(authorize(registry(), { type: 'basic', fields: {} }, CONTEXT)[0]?.value).toBe('Basic Og==');
  });

  it('Given Basic, then it sends no query parameter', () => {
    const config: AuthConfig = { type: 'basic', fields: { username: 'u', password: 'p' } };
    expect(authorizeQuery(registry(), config, CONTEXT)).toEqual([]);
  });
});

describe('API Key', () => {
  it('Given Add to Header, then the header is sent and no query parameter is added', () => {
    const config = apiKey({ key: 'X-Key', value: 'k1', in: 'header' });
    expect(authorize(registry(), config, CONTEXT)).toEqual([{ name: 'X-Key', value: 'k1' }]);
    expect(authorizeQuery(registry(), config, CONTEXT)).toEqual([]);
  });

  it('Given no place chosen, then the key goes to the header', () => {
    expect(authorize(registry(), apiKey({ key: 'X-Key' }), CONTEXT)).toEqual([{ name: 'X-Key', value: '' }]);
  });

  it('Given Add to Query Params, then the parameter is added and no header is sent', () => {
    const config = apiKey({ key: 'key', value: 'k2', in: 'query' });
    expect(authorize(registry(), config, CONTEXT)).toEqual([]);
    expect(authorizeQuery(registry(), config, CONTEXT)).toEqual([{ name: 'key', value: 'k2' }]);
    expect(authorizeQuery(registry(), apiKey({ key: 'key', in: 'query' }), CONTEXT)).toEqual([
      { name: 'key', value: '' },
    ]);
  });

  it('Given an invalid configuration, then a typed error is thrown', () => {
    for (const fields of [{ in: 'cookie', key: 'k' }, { in: 'header' }, { key: 'bad name', in: 'header' }]) {
      expect(() => authorize(registry(), apiKey(fields), CONTEXT)).toThrow(AuthError);
    }
    expect(() => authorizeQuery(registry(), apiKey({ key: '', in: 'query' }), CONTEXT)).toThrow(AuthError);
  });

  it('Given a query name with spaces, then it is accepted for the query', () => {
    expect(authorizeQuery(registry(), apiKey({ key: 'my key', value: 'v', in: 'query' }), CONTEXT)).toHaveLength(1);
  });
});

describe('authorizeQuery', () => {
  it('Given none or inherit, then nothing is added; given an unknown type, then it is refused', () => {
    expect(authorizeQuery(registry(), NO_AUTH_CONFIG, CONTEXT)).toEqual([]);
    expect(authorizeQuery(registry(), INHERIT_CONFIG, CONTEXT)).toEqual([]);
    expect(() => authorizeQuery(registry(), { type: 'oauth2', fields: {} }, CONTEXT)).toThrow(AuthError);
  });

  it('Given a bearer, then it has no query', () => {
    expect(authorizeQuery(registry(), bearer('t'), CONTEXT)).toEqual([]);
  });
});

describe('the auth type catalogue', () => {
  it('Given the dropdown, then it lists the 14 types of the business requirements in order, each with help text and a link', () => {
    expect(AUTH_TYPES.map((type) => type.label)).toEqual([
      'Inherit auth from parent',
      'No Auth',
      'API Key',
      'Bearer Token',
      'JWT Bearer',
      'Basic Auth',
      'Digest Auth',
      'OAuth 1.0',
      'OAuth 2.0',
      'Hawk Authentication',
      'AWS Signature',
      'NTLM Authentication',
      'Akamai EdgeGrid',
      'ASAP (Atlassian)',
    ]);
    for (const type of AUTH_TYPES) {
      expect(type.help).not.toBe('');
      expect(type.helpUrl).toMatch(/^https:\/\//);
    }
  });

  it('Given a collection, then it offers the same list without "inherit"', () => {
    expect(COLLECTION_AUTH_TYPES.map((type) => type.id)).not.toContain('inherit');
    expect(COLLECTION_AUTH_TYPES).toHaveLength(AUTH_TYPES.length - 1);
  });

  it('Given the registry, then a type is available only when it can be sent', () => {
    const entries = registry().catalogue();
    const available = (id: string): boolean | undefined => entries.find((entry) => entry.id === id)?.available;
    expect(available('inherit')).toBe(true);
    expect(available('none')).toBe(true);
    expect(available('bearer')).toBe(true);
    expect(available('oauth2')).toBe(false);
  });
});

describe('parseAuthConfig', () => {
  it('Given a known type with text fields, then a copy is returned', () => {
    const source = { type: 'bearer', fields: { token: 'a' } };
    const parsed = parseAuthConfig(source);
    expect(parsed).toEqual(source);
    expect(parsed.fields).not.toBe(source.fields);
  });

  it('Given a config without fields, then the fields are empty', () => {
    expect(parseAuthConfig({ type: 'none' })).toEqual(NO_AUTH_CONFIG);
  });

  it.each([
    [undefined, 'INVALID_CONFIG'],
    [null, 'INVALID_CONFIG'],
    ['bearer', 'INVALID_CONFIG'],
    [{ type: 'magic' }, 'UNKNOWN_TYPE'],
    [{ type: 7 }, 'UNKNOWN_TYPE'],
    [{ type: 'bearer', fields: { token: 5 } }, 'INVALID_CONFIG'],
  ])('Given %j, then a typed error %s is thrown', (value, code) => {
    expect(() => parseAuthConfig(value)).toThrow(expect.objectContaining({ code }) as Error);
  });
});

describe('inheritance resolution through folder chains', () => {
  it('Given a request with its own type, then it overrides every parent', () => {
    const result = resolveInheritance(bearer('own'), [{ id: 'p', config: bearer('parent') }]);
    expect(result).toEqual({ config: bearer('own'), source: { kind: 'own' } });
  });

  it('Given a request that inherits, then the nearest ancestor that does not inherit provides the auth', () => {
    const chain = [
      { id: 'f1', config: INHERIT_CONFIG },
      { id: 'f2', config: undefined },
      { id: 'f3', config: bearer('folder') },
      { id: 'c', config: bearer('collection') },
    ];
    expect(resolveInheritance(INHERIT_CONFIG, chain)).toEqual({
      config: bearer('folder'),
      source: { kind: 'ancestor', index: 2, id: 'f3' },
    });
  });

  it('Given a collection with No Auth above a folder with Bearer, then the nearest one wins', () => {
    const result = resolveInheritance(INHERIT_CONFIG, [
      { id: 'c', config: NO_AUTH_CONFIG },
      { id: 'f', config: bearer('x') },
    ]);
    expect(result.config).toEqual(NO_AUTH_CONFIG);
    expect(result.source).toEqual({ kind: 'ancestor', index: 0, id: 'c' });
  });

  it('Given every level inherits or has no row, then nothing provides auth', () => {
    expect(
      resolveInheritance(INHERIT_CONFIG, [
        { id: 'a', config: INHERIT_CONFIG },
        { id: 'b', config: undefined },
      ]),
    ).toEqual({
      config: NO_AUTH_CONFIG,
      source: { kind: 'none' },
    });
    expect(resolveInheritance(INHERIT_CONFIG, [])).toEqual({ config: NO_AUTH_CONFIG, source: { kind: 'none' } });
  });

  it('Given the configs, then inherits tells the follow-the-parent type apart', () => {
    expect(inherits(INHERIT_CONFIG)).toBe(true);
    expect(inherits(NO_AUTH_CONFIG)).toBe(false);
  });
});

describe('the registry', () => {
  it('Given a registered type, then it is found; given a known type without a strategy, then it is not available', () => {
    const r = registry();
    expect(r.find('bearer')).toBe(bearerStrategy);
    expect(r.find('oauth2')).toBeUndefined();
    expect(() => r.require('oauth2')).toThrow(expect.objectContaining({ code: 'NOT_AVAILABLE' }) as Error);
    expect(() => r.require('magic')).toThrow(expect.objectContaining({ code: 'UNKNOWN_TYPE' }) as Error);
  });

  it('Given secrets, then they are masked, an empty secret stays empty and a type without a strategy is returned as it is', () => {
    const r = registry();
    expect(r.mask(bearer('secret')).fields['token']).toBe(MASK);
    expect(r.mask(bearer('')).fields['token']).toBe('');
    expect(r.mask(NO_AUTH_CONFIG)).toBe(NO_AUTH_CONFIG);
  });
});

describe('authorize', () => {
  it('Given Bearer, then the Authorization header is produced', () => {
    expect(authorize(registry(), bearer('abc'), CONTEXT)).toEqual([{ name: 'Authorization', value: 'Bearer abc' }]);
  });

  it('Given a bearer without a token field, then the header carries an empty token', () => {
    expect(authorize(registry(), { type: 'bearer', fields: {} }, CONTEXT)).toEqual([
      { name: 'Authorization', value: 'Bearer ' },
    ]);
  });

  it('Given No Auth or a config nobody provides, then nothing is added', () => {
    expect(authorize(registry(), NO_AUTH_CONFIG, CONTEXT)).toEqual([]);
    expect(authorize(registry(), INHERIT_CONFIG, CONTEXT)).toEqual([]);
  });

  it('Given an invalid or unavailable configuration, then a typed error stops the send', () => {
    expect(() => authorize(registry(), { type: 'bearer', fields: { other: 'x' } }, CONTEXT)).toThrow(AuthError);
    expect(() => authorize(registry(), { type: 'oauth2', fields: {} }, CONTEXT)).toThrow(AuthError);
  });

  it('Given the preview, then a configuration that cannot be sent shows nothing and another failure is not hidden', () => {
    expect(previewHeaders(registry(), bearer('abc'), CONTEXT)).toHaveLength(1);
    expect(previewHeaders(registry(), { type: 'oauth2', fields: {} }, CONTEXT)).toEqual([]);
    const broken: AuthStrategy = {
      type: 'apikey',
      fields: [],
      validate: () => undefined,
      headers: () => {
        throw new TypeError('boom');
      },
    };
    expect(() => previewHeaders(new AuthRegistry().register(broken), { type: 'apikey', fields: {} }, CONTEXT)).toThrow(
      TypeError,
    );
  });

  it('Given checkFields, then an unknown field and a line break are refused', () => {
    expect(() => {
      checkFields(bearerStrategy.fields, { token: 'ok' });
    }).not.toThrow();
    expect(() => {
      checkFields(bearerStrategy.fields, { nope: 'x' });
    }).toThrow(AuthError);
    expect(() => {
      checkFields(bearerStrategy.fields, { token: 'a\nb' });
    }).toThrow(AuthError);
  });
});

describe('AuthService', () => {
  const setup = (): { service: AuthService; store: MemoryStore } => {
    const store = new MemoryStore();
    return { service: new AuthService(store, registry()), store };
  };

  it('Given nothing stored, then an element inherits', () => {
    expect(setup().service.get('r1')).toEqual(INHERIT_CONFIG);
  });

  it('Given a valid configuration, then it is stored in the workspace of the element and read back', () => {
    const { service, store } = setup();
    expect(service.set('c1', 'w1', bearer('abc'))).toEqual(bearer('abc'));
    expect(store.rows.get('c1')?.workspaceId).toBe('w1');
    expect(service.get('c1')).toEqual(bearer('abc'));
    expect(service.set('c1', 'w1', NO_AUTH_CONFIG)).toEqual(NO_AUTH_CONFIG);
  });

  it('Given "inherit" is chosen again, then the stored row is removed', () => {
    const { service, store } = setup();
    service.set('r1', 'w1', bearer('abc'));
    expect(service.set('r1', 'w1', INHERIT_CONFIG)).toEqual(INHERIT_CONFIG);
    expect(store.rows.has('r1')).toBe(false);
  });

  it('Given an invalid, unknown or unavailable configuration, then nothing is stored', () => {
    const { service, store } = setup();
    expect(() => service.set('r1', 'w1', { type: 'bearer', fields: { nope: 'x' } })).toThrow(AuthError);
    expect(() => service.set('r1', 'w1', { type: 'oauth2' })).toThrow(AuthError);
    expect(() => service.set('r1', 'w1', 3)).toThrow(AuthError);
    expect(store.rows.size).toBe(0);
  });

  it('Given a collection with Bearer and a request that inherits, then the parent provides the auth and is named', () => {
    const { service } = setup();
    service.set('col', 'w1', bearer('parent'));
    expect(service.resolve(INHERIT_CONFIG, ['folder', 'col'])).toEqual({
      config: bearer('parent'),
      source: { kind: 'ancestor', index: 1, id: 'col' },
      providerId: 'col',
    });
  });

  it('Given the request chooses another type, then it overrides the parent; given no provider, then none is used', () => {
    const { service } = setup();
    service.set('col', 'w1', bearer('parent'));
    expect(service.resolve(bearer('mine'), ['col'])).toEqual({ config: bearer('mine'), source: { kind: 'own' } });
    expect(service.resolve(INHERIT_CONFIG, [])).toEqual({ config: NO_AUTH_CONFIG, source: { kind: 'none' } });
  });
});
