import { createSecretKey, createHmac, constants, generateKeyPairSync, verify, type KeyObject } from 'node:crypto';
import { runCase, startCorpusServer, type CorpusServer } from '@api-client/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  AuthError,
  authorize,
  authorizeQuery,
  checkFields,
  defaultAuthRegistry,
  previewHeaders,
  asapStrategy,
  jwtStrategy,
  type AuthConfig,
} from './index.js';
import { checkKeyFits } from './application/signing.js';
import { describeAuthContract } from './contract/auth.contract.js';

const CONTEXT = { now: new Date('2026-01-01T00:00:00.000Z'), nonce: 'fixed-nonce' };
const NOW_SECONDS = Math.floor(CONTEXT.now.getTime() / 1000);
const registry = defaultAuthRegistry();

/** Keys are made when the tests run: no key is committed. */
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const otherRsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const weakRsa = generateKeyPairSync('rsa', { modulusLength: 1024 });
const curveOf = (algorithm: string): string =>
  ({ ES256: 'prime256v1', ES384: 'secp384r1', ES512: 'secp521r1' })[algorithm] ?? '';
const curves = {
  ES256: generateKeyPairSync('ec', { namedCurve: 'prime256v1' }),
  ES384: generateKeyPairSync('ec', { namedCurve: 'secp384r1' }),
  ES512: generateKeyPairSync('ec', { namedCurve: 'secp521r1' }),
};

const pem = (key: KeyObject): string => key.export({ type: 'pkcs8', format: 'pem' }).toString();
const der = (key: KeyObject): Buffer => key.export({ type: 'pkcs8', format: 'der' });

const pairFor = (algorithm: string): { privateKey: KeyObject; publicKey: KeyObject } =>
  algorithm.startsWith('ES') ? curves[algorithm as keyof typeof curves] : rsa;

const jwt = (fields: Record<string, string>): AuthConfig => ({ type: 'jwt', fields });
const asap = (fields: Record<string, string>): AuthConfig => ({ type: 'asap', fields });

interface Decoded {
  readonly header: Record<string, unknown>;
  readonly payload: Record<string, unknown>;
  readonly input: string;
  readonly signature: Buffer;
}

const decode = (token: string): Decoded => {
  const [header = '', payload = '', signature = ''] = token.split('.');
  return {
    header: JSON.parse(Buffer.from(header, 'base64url').toString()) as Record<string, unknown>,
    payload: JSON.parse(Buffer.from(payload, 'base64url').toString()) as Record<string, unknown>,
    input: `${header}.${payload}`,
    signature: Buffer.from(signature, 'base64url'),
  };
};

/** Verifies the signature with the public key, the way a service that holds the key would. */
function verifies(token: string, algorithm: string, publicKey: KeyObject): boolean {
  const { input, signature } = decode(token);
  const hash = `sha${algorithm.slice(2)}`;
  const family = algorithm.slice(0, 2);
  if (family === 'PS') {
    return verify(
      hash,
      Buffer.from(input),
      { key: publicKey, padding: constants.RSA_PKCS1_PSS_PADDING, saltLength: constants.RSA_PSS_SALTLEN_DIGEST },
      signature,
    );
  }
  if (family === 'ES') {
    return verify(hash, Buffer.from(input), { key: publicKey, dsaEncoding: 'ieee-p1363' }, signature);
  }
  return verify(hash, Buffer.from(input), publicKey, signature);
}

const bearerToken = (value: string | undefined): string => (value ?? '').replace(/^Bearer /, '');
const tokenOf = (config: AuthConfig): string => bearerToken(authorize(registry, config, CONTEXT)[0]?.value);

describeAuthContract(registry, jwtStrategy, {
  valid: { algorithm: 'RS256', secret: 'shh', privateKey: pem(rsa.privateKey), payload: '{"a":1}' },
});
describeAuthContract(registry, asapStrategy, {
  valid: { alg: 'RS256', iss: 'me', aud: 'them', kid: 'k/1', privateKey: pem(rsa.privateKey), claims: '{"a":1}' },
});

describe('JWT Bearer with a secret', () => {
  it('Given HS256 and a secret, then a token signed for the payload is sent with the prefix Bearer', () => {
    const config = jwt({ algorithm: 'HS256', secret: 'secret', payload: '{"user":"ann","n":1}' });
    const [header] = authorize(registry, config, CONTEXT);
    expect(header?.name).toBe('Authorization');
    expect(header?.value.startsWith('Bearer ')).toBe(true);
    const token = decode(bearerToken(header?.value));
    expect(token.header).toEqual({ alg: 'HS256' });
    expect(token.payload).toEqual({ user: 'ann', n: 1 });
    const expected = createHmac('sha256', 'secret').update(token.input).digest();
    expect(token.signature.equals(expected)).toBe(true);
  });

  it('Given HS384 and HS512, then the signature uses the matching hash', () => {
    for (const [algorithm, hash] of [
      ['HS384', 'sha384'],
      ['HS512', 'sha512'],
    ] as const) {
      const token = decode(tokenOf(jwt({ algorithm, secret: 's' })));
      expect(token.header).toEqual({ alg: algorithm });
      expect(token.signature.equals(createHmac(hash, 's').update(token.input).digest())).toBe(true);
    }
  });

  it('Given no algorithm and no payload, then HS256 signs an empty payload', () => {
    const token = decode(tokenOf(jwt({ secret: 's' })));
    expect(token.header).toEqual({ alg: 'HS256' });
    expect(token.payload).toEqual({});
  });

  it('Given "Secret Base64 encoded", then the secret is decoded before it signs', () => {
    const encoded = Buffer.from('raw-secret-bytes').toString('base64');
    const token = decode(tokenOf(jwt({ secret: encoded, isSecretBase64Encoded: 'true' })));
    expect(
      token.signature.equals(createHmac('sha256', Buffer.from('raw-secret-bytes')).update(token.input).digest()),
    ).toBe(true);
    const plain = decode(tokenOf(jwt({ secret: encoded, isSecretBase64Encoded: 'false' })));
    expect(plain.signature.equals(createHmac('sha256', encoded).update(plain.input).digest())).toBe(true);
  });

  it('Given custom JWT headers, then they are applied and the algorithm field wins over an alg in them', () => {
    const token = decode(
      tokenOf(jwt({ secret: 's', algorithm: 'HS384', header: '{"typ":"JWT","kid":"k1","alg":"none"}' })),
    );
    expect(token.header).toEqual({ typ: 'JWT', kid: 'k1', alg: 'HS384' });
  });

  it('Given a custom prefix, then the header carries it; given an empty prefix, then the token alone', () => {
    const prefixed = authorize(registry, jwt({ secret: 's', headerPrefix: 'Token' }), CONTEXT)[0]?.value ?? '';
    expect(prefixed.startsWith('Token ey')).toBe(true);
    const bare = authorize(registry, jwt({ secret: 's', headerPrefix: '' }), CONTEXT)[0]?.value ?? '';
    expect(bare.startsWith('ey')).toBe(true);
  });

  it('Given Query Params, then the token goes to the configured name and no header is sent', () => {
    const config = jwt({ secret: 's', addTokenTo: 'queryParam', queryParamKey: 'jwt', payload: '{"a":1}' });
    expect(authorize(registry, config, CONTEXT)).toEqual([]);
    const [query] = authorizeQuery(registry, config, CONTEXT);
    expect(query?.name).toBe('jwt');
    expect(decode(query?.value ?? '').payload).toEqual({ a: 1 });
    const unnamed = authorizeQuery(registry, jwt({ secret: 's', addTokenTo: 'queryParam' }), CONTEXT)[0];
    expect(unnamed?.name).toBe('token');
  });

  it('Given the token goes to the header, then no query parameter is added', () => {
    expect(authorizeQuery(registry, jwt({ secret: 's' }), CONTEXT)).toEqual([]);
  });
});

describe('JWT Bearer with a private key', () => {
  it.each(['RS256', 'RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512'])(
    'Given %s and a PKCS #8 key, then the token verifies with the matching public key',
    (algorithm) => {
      const { privateKey, publicKey } = pairFor(algorithm);
      const token = tokenOf(jwt({ algorithm, privateKey: pem(privateKey), payload: '{"sub":"x"}' }));
      expect(decode(token).header).toEqual({ alg: algorithm });
      expect(verifies(token, algorithm, publicKey)).toBe(true);
      const other = algorithm.startsWith('ES')
        ? generateKeyPairSync('ec', { namedCurve: curveOf(algorithm) })
        : otherRsa;
      expect(verifies(token, algorithm, other.publicKey)).toBe(false);
    },
  );

  it('Given a key pasted on one line, then the token is still signed', () => {
    const oneLine = pem(rsa.privateKey).replace(/\r?\n/g, '');
    expect(verifies(tokenOf(jwt({ algorithm: 'RS256', privateKey: oneLine })), 'RS256', rsa.publicKey)).toBe(true);
  });

  it('Given a key with line breaks, then the form field is accepted and the one-line fields are not', () => {
    expect(() => {
      jwtStrategy.validate({ algorithm: 'RS256', privateKey: pem(rsa.privateKey) });
    }).not.toThrow();
    expect(() => {
      jwtStrategy.validate({ secret: 's', headerPrefix: 'a\nb' });
    }).toThrow(AuthError);
  });
});

/** Node supports RSA-PSS keys, but its type declarations do not list them. */
const generatePss = generateKeyPairSync as unknown as (
  type: 'rsa-pss',
  options: Record<string, unknown>,
) => { privateKey: KeyObject; publicKey: KeyObject };

describe('RSA-PSS keys', () => {
  const pssKey = generatePss('rsa-pss', { modulusLength: 2048 });
  const restricted = generatePss('rsa-pss', {
    modulusLength: 2048,
    hashAlgorithm: 'sha384',
    mgf1HashAlgorithm: 'sha384',
    saltLength: 48,
  });

  it('Given an RSA-PSS key, then PS256 signs a token that verifies and RS256 refuses the key', () => {
    const token = tokenOf(jwt({ algorithm: 'PS256', privateKey: pem(pssKey.privateKey) }));
    expect(verifies(token, 'PS256', pssKey.publicKey)).toBe(true);
    expect(() => tokenOf(jwt({ algorithm: 'RS256', privateKey: pem(pssKey.privateKey) }))).toThrow(/RSA private key/);
  });

  it('Given an RSA-PSS key restricted to SHA-384, then PS384 signs and PS256 is refused', () => {
    const token = tokenOf(jwt({ algorithm: 'PS384', privateKey: pem(restricted.privateKey) }));
    expect(verifies(token, 'PS384', restricted.publicKey)).toBe(true);
    expect(() => tokenOf(jwt({ algorithm: 'PS256', privateKey: pem(restricted.privateKey) }))).toThrow(
      /cannot sign with PS256/,
    );
  });
});

describe('JWT Bearer refuses what it cannot sign', () => {
  const refused = (fields: Record<string, string>, message: RegExp): void => {
    expect(() => authorize(registry, jwt(fields), CONTEXT)).toThrow(AuthError);
    expect(() => authorize(registry, jwt(fields), CONTEXT)).toThrow(message);
    expect(previewHeaders(registry, jwt(fields), CONTEXT)).toEqual([]);
  };

  it('Given an unknown algorithm, then it is refused', () => {
    refused({ algorithm: 'none', secret: 's' }, /not supported/);
  });

  it('Given a Base64 secret that decodes to nothing, then it is refused', () => {
    refused({ secret: '=', isSecretBase64Encoded: 'true' }, /decodes to nothing/);
  });

  it('Given no secret or no private key, then it is refused', () => {
    refused({ algorithm: 'HS256' }, /secret/);
    refused({ algorithm: 'RS256', privateKey: '  ' }, /private key/);
  });

  it('Given text that is not a PKCS #8 PEM key, then it is refused', () => {
    refused({ algorithm: 'RS256', privateKey: 'not a key' }, /PKCS #8/);
    const pkcs1 = rsa.privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();
    refused({ algorithm: 'RS256', privateKey: pkcs1 }, /PKCS #8/);
    refused(
      { algorithm: 'RS256', privateKey: '-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----' },
      /not a valid PKCS #8/,
    );
  });

  it('Given a key that does not fit the algorithm, then it is refused', () => {
    refused({ algorithm: 'RS256', privateKey: pem(curves.ES256.privateKey) }, /RSA private key/);
    refused({ algorithm: 'PS256', privateKey: pem(curves.ES256.privateKey) }, /RSA private key/);
    refused({ algorithm: 'ES256', privateKey: pem(rsa.privateKey) }, /EC private key/);
    refused({ algorithm: 'ES256', privateKey: pem(curves.ES384.privateKey) }, /on its own curve/);
    refused({ algorithm: 'RS256', privateKey: pem(weakRsa.privateKey) }, /at least 2048 bits/);
  });

  it('Given a header or payload that is not a JSON object, then it is refused', () => {
    refused({ secret: 's', payload: '{oops' }, /payload is not valid JSON/);
    refused({ secret: 's', payload: '[1]' }, /payload must be a JSON object/);
    refused({ secret: 's', payload: 'null' }, /payload must be a JSON object/);
    refused({ secret: 's', header: '5' }, /header must be a JSON object/);
  });

  it('Given an unknown place for the token, then it is refused', () => {
    refused({ secret: 's', addTokenTo: 'cookie' }, /header or to the query/);
  });
});

describe('checkKeyFits', () => {
  it('Given a key that is not an asymmetric key, then every algorithm refuses it', () => {
    const secret = createSecretKey(Buffer.from('s'));
    for (const algorithm of ['RS256', 'ES256']) {
      expect(() => {
        checkKeyFits(secret, algorithm);
      }).toThrow(AuthError);
    }
  });
});

describe('ASAP', () => {
  const base = (): Record<string, string> => ({
    iss: 'issuer',
    aud: 'audience',
    kid: 'issuer/key-1',
    privateKey: pem(rsa.privateKey),
  });

  it('Given the required fields, then an RS256 token is sent with the key id and the defaults', () => {
    const [header] = authorize(registry, asap(base()), CONTEXT);
    expect(header?.name).toBe('Authorization');
    expect(header?.value.startsWith('Bearer ')).toBe(true);
    const token = decode(bearerToken(header?.value));
    expect(token.header).toEqual({ alg: 'RS256', kid: 'issuer/key-1' });
    expect(token.payload).toEqual({
      iat: NOW_SECONDS,
      iss: 'issuer',
      sub: 'issuer',
      jti: 'fixed-nonce',
      aud: 'audience',
      exp: NOW_SECONDS + 3600,
    });
    expect(verifies(bearerToken(header?.value), 'RS256', rsa.publicKey)).toBe(true);
  });

  it('Given a subject, an expiry and extra claims, then they are in the token and the claims win over the fields', () => {
    const token = decode(
      tokenOf(
        asap({
          ...base(),
          sub: 'subject',
          exp: '60',
          claims:
            '{"extra":true,"iss":"claim-issuer","aud":["a","b"],"jti":"fixed","iat":10,"exp":99,"kid":"claim-kid"}',
        }),
      ),
    );
    expect(token.header).toEqual({ alg: 'RS256', kid: 'claim-kid' });
    expect(token.payload).toMatchObject({
      extra: true,
      iss: 'claim-issuer',
      sub: 'subject',
      aud: ['a', 'b'],
      jti: 'fixed',
      iat: 10,
      exp: 99,
    });
    const lifetime = decode(tokenOf(asap({ ...base(), exp: '60' })));
    expect(lifetime.payload['exp']).toBe(NOW_SECONDS + 60);
  });

  it.each(['RS384', 'RS512', 'PS256', 'PS384', 'PS512', 'ES256', 'ES384', 'ES512'])(
    'Given %s, then the token verifies with the matching public key',
    (algorithm) => {
      const { privateKey, publicKey } = pairFor(algorithm);
      const token = tokenOf(asap({ ...base(), alg: algorithm, privateKey: pem(privateKey) }));
      expect(decode(token).header).toMatchObject({ alg: algorithm });
      expect(verifies(token, algorithm, publicKey)).toBe(true);
    },
  );

  it('Given the data URI of a key file, then its key signs the token; the quotes around it are ignored', () => {
    const uri = `data:application/pkcs8;kid=issuer/key-1;base64,${der(rsa.privateKey).toString('base64')}`;
    expect(verifies(tokenOf(asap({ ...base(), privateKey: uri })), 'RS256', rsa.publicKey)).toBe(true);
    expect(verifies(tokenOf(asap({ ...base(), privateKey: `"${uri}"` })), 'RS256', rsa.publicKey)).toBe(true);
  });

  const refused = (fields: Record<string, string>, message: RegExp): void => {
    expect(() => authorize(registry, asap(fields), CONTEXT)).toThrow(AuthError);
    expect(() => authorize(registry, asap(fields), CONTEXT)).toThrow(message);
  };

  it('Given a missing required field, then it is refused', () => {
    refused({ ...base(), kid: '' }, /required/);
    refused({ ...base(), iss: '' }, /required/);
    refused({ ...base(), aud: '' }, /required/);
    refused({ ...base(), privateKey: '' }, /needs a private key/);
  });

  it('Given an unknown algorithm or a symmetric one, then it is refused', () => {
    refused({ ...base(), alg: 'HS256' }, /not supported/);
    refused({ ...base(), alg: 'none' }, /not supported/);
  });

  it('Given a key that is not valid, then it is refused', () => {
    refused({ ...base(), privateKey: 'garbage' }, /PKCS #8/);
    refused({ ...base(), privateKey: 'data:application/pkcs8;kid=issuer/key-1;base64,@@' }, /malformed/);
    refused({ ...base(), privateKey: 'data:application/pkcs8;kid=issuer/key-1' }, /malformed/);
    refused({ ...base(), privateKey: 'data:text/plain;base64,AAAA' }, /malformed/);
    refused(
      { ...base(), privateKey: `data:application/pkcs8;kid=other;base64,${der(rsa.privateKey).toString('base64')}` },
      /key id does not match/,
    );
    refused({ ...base(), alg: 'ES256' }, /EC private key/);
  });

  it('Given claims that are not a JSON object, then they are refused', () => {
    refused({ ...base(), claims: '{nope' }, /claims is not valid JSON/);
    refused({ ...base(), claims: '[]' }, /claims must be a JSON object/);
  });

  it('Given a line break in a one-line field, then it is refused', () => {
    expect(() => {
      checkFields(asapStrategy.fields, { iss: 'a\nb' });
    }).toThrow(AuthError);
  });
});

describe('compatibility: the tokens match what the Postman runtime sends', () => {
  let server: CorpusServer;
  beforeAll(async () => {
    server = await startCorpusServer();
  });
  afterAll(async () => {
    await server.close();
  });

  /** Runs one request with the auth through postman-runtime; `script` asserts on the echo of what the server saw. */
  async function viaPostman(auth: object, script: string): Promise<void> {
    const result = await runCase({
      id: 'jwt',
      group: 'auth',
      collection: {
        info: { name: 'j', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json' },
        item: [
          {
            name: 'j',
            event: [{ listen: 'test', script: { exec: [script] } }],
            request: { method: 'GET', header: [], url: `${server.baseUrl}/echo/x`, auth },
          },
        ],
      },
    });
    expect(result.errors).toEqual([]);
    expect(result.assertions.length).toBeGreaterThan(0);
    expect(result.assertions.filter((assertion) => !assertion.passed)).toEqual([]);
  }

  const entries = (fields: Record<string, string | boolean>): { key: string; value: string | boolean }[] =>
    Object.entries(fields).map(([key, value]) => ({ key, value }));

  const sameHeader = (expected: string): string =>
    `pm.test('same token', () => pm.expect(pm.response.json().headers.authorization).to.equal(${JSON.stringify(expected)}));`;

  it('Given HS256 with a custom header, then Postman sends the same token in the Authorization header', async () => {
    const fields = { algorithm: 'HS256', secret: 'k', payload: '{"a":1}', header: '{"typ":"JWT"}' };
    const expected = authorize(registry, jwt(fields), CONTEXT)[0]?.value ?? '';
    await viaPostman({ type: 'jwt', jwt: entries(fields) }, sameHeader(expected));
  });

  it('Given a Base64 secret and no prefix, then Postman sends the same bare token', async () => {
    const secret = Buffer.from('raw-secret').toString('base64');
    const fields = { algorithm: 'HS512', secret, payload: '{"b":2}', headerPrefix: '' };
    const expected = authorize(registry, jwt({ ...fields, isSecretBase64Encoded: 'true' }), CONTEXT)[0]?.value ?? '';
    await viaPostman({ type: 'jwt', jwt: entries({ ...fields, isSecretBase64Encoded: true }) }, sameHeader(expected));
  });

  it('Given RS256 and a key, then Postman sends the same token', async () => {
    const fields = { algorithm: 'RS256', privateKey: pem(rsa.privateKey), payload: '{"c":3}' };
    const expected = authorize(registry, jwt(fields), CONTEXT)[0]?.value ?? '';
    await viaPostman({ type: 'jwt', jwt: entries(fields) }, sameHeader(expected));
  });

  it('Given Query Params, then Postman adds the token under the same name', async () => {
    const fields = { secret: 'k', payload: '{"d":4}', addTokenTo: 'queryParam', queryParamKey: 'jwt' };
    const expected = authorizeQuery(registry, jwt(fields), CONTEXT)[0]?.value ?? '';
    await viaPostman(
      { type: 'jwt', jwt: entries({ algorithm: 'HS256', ...fields }) },
      `pm.test('same token', () => pm.expect(pm.response.json().query).to.equal('?jwt=' + ${JSON.stringify(expected)}));`,
    );
  });

  it('Given ASAP, then Postman sends a token with the same header and the same claims', async () => {
    const fields = {
      alg: 'RS256',
      iss: 'issuer',
      aud: 'audience',
      kid: 'issuer/key-1',
      privateKey: pem(rsa.privateKey),
    };
    const script = `
      const part = (i) => JSON.parse(atob(pm.response.json().headers.authorization.split(' ')[1].split('.')[i].replace(/-/g, '+').replace(/_/g, '/')));
      pm.test('header', () => pm.expect(part(0)).to.eql({ alg: 'RS256', kid: 'issuer/key-1' }));
      pm.test('claims', () => {
        const claims = part(1);
        pm.expect(Object.keys(claims).sort()).to.eql(['aud', 'exp', 'iat', 'iss', 'jti', 'sub']);
        pm.expect([claims.iss, claims.sub, claims.aud]).to.eql(['issuer', 'issuer', 'audience']);
        pm.expect(claims.exp - claims.iat).to.equal(3600);
      });`;
    await viaPostman({ type: 'asap', asap: entries(fields) }, script);
    const ours = decode(tokenOf(asap(fields)));
    expect(ours.header).toEqual({ alg: 'RS256', kid: 'issuer/key-1' });
    expect(Object.keys(ours.payload).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'jti', 'sub']);
  });
});

describe('the strategies are registered', () => {
  it('Given the registry, then JWT Bearer and ASAP are available', () => {
    const available = (id: string): boolean | undefined =>
      registry.catalogue().find((entry) => entry.id === id)?.available;
    expect(available('jwt')).toBe(true);
    expect(available('asap')).toBe(true);
  });
});
