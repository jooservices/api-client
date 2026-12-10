import type { KeyObject } from 'node:crypto';
import { AuthError } from '../domain/index.js';
import { checkFields } from './fields.js';
import type { AuthContext, AuthHeader, AuthQuery, AuthStrategy } from './ports.js';
import {
  KEY_ALGORITHMS,
  SECRET_ALGORITHMS,
  checkKeyFits,
  parseJsonObject,
  privateKeyFromDer,
  privateKeyFromPem,
  signToken,
  type JsonObject,
} from './signing.js';

type Fields = Readonly<Record<string, string>>;

const text = (fields: Fields, name: string): string => fields[name] ?? '';
const invalid = (message: string): AuthError => new AuthError('INVALID_CONFIG', message);
const oneOf = (list: readonly string[], value: string): boolean => list.includes(value);

/** What goes after "Bearer" in the Authorization header of a signed token. */
const BEARER = 'Bearer';

/** The first of the values that is set, as the claims of an ASAP token fall back from the claims to the fields. */
const firstSet = (...values: readonly unknown[]): unknown =>
  values.find((value) => value !== undefined && value !== '');

// ---------------------------------------------------------------------------------------------------------------
// JWT Bearer
// ---------------------------------------------------------------------------------------------------------------

const JWT_DEFAULT_ALGORITHM = 'HS256';
const JWT_PLACES = ['header', 'queryParam'] as const;
const JWT_DEFAULT_PLACE = 'header';
const JWT_DEFAULT_QUERY_KEY = 'token';

const jwtPlace = (fields: Fields): string => fields['addTokenTo'] ?? JWT_DEFAULT_PLACE;

/** The key of a JWT: the secret (read as Base64 when the box says so) or the private key of the algorithm. */
function jwtKey(fields: Fields, algorithm: string): Buffer | KeyObject {
  if (oneOf(SECRET_ALGORITHMS, algorithm)) {
    const secret = text(fields, 'secret');
    if (secret === '') throw invalid('The JWT needs a secret.');
    const bytes = Buffer.from(secret, fields['isSecretBase64Encoded'] === 'true' ? 'base64' : 'utf8');
    if (bytes.length === 0) throw invalid('The secret decodes to nothing.');
    return bytes;
  }
  const pem = text(fields, 'privateKey');
  if (pem.trim() === '') throw invalid('The JWT needs a private key.');
  const key = privateKeyFromPem(pem);
  checkKeyFits(key, algorithm);
  return key;
}

/** The JWT the fields describe, signed; a field that cannot be used is a typed error. */
function jwtToken(fields: Fields): string {
  const algorithm = fields['algorithm'] ?? JWT_DEFAULT_ALGORITHM;
  if (!oneOf(SECRET_ALGORITHMS, algorithm) && !oneOf(KEY_ALGORITHMS, algorithm)) {
    throw invalid(`The algorithm "${algorithm}" is not supported.`);
  }
  const header = parseJsonObject(text(fields, 'header'), 'JWT header');
  const payload = parseJsonObject(text(fields, 'payload'), 'JWT payload');
  return signToken(algorithm, header, payload, jwtKey(fields, algorithm));
}

/**
 * JWT Bearer: signs a token over the payload with HS, RS, PS or ES and sends it as `Authorization: <prefix> <token>`
 * or as a query parameter (FR-AUTH-05). The prefix is `Bearer` unless the field is set, and empty means none.
 */
export const jwtStrategy: AuthStrategy = {
  type: 'jwt',
  fields: [
    { name: 'algorithm', label: 'Algorithm', secret: false },
    { name: 'secret', label: 'Secret', secret: true },
    { name: 'isSecretBase64Encoded', label: 'Secret Base64 encoded', secret: false },
    { name: 'privateKey', label: 'Private key', secret: true, multiline: true },
    { name: 'header', label: 'Header', secret: false, multiline: true },
    { name: 'payload', label: 'Payload', secret: false, multiline: true },
    { name: 'addTokenTo', label: 'Add JWT token to', secret: false },
    { name: 'headerPrefix', label: 'Request header prefix', secret: false },
    { name: 'queryParamKey', label: 'Query param key', secret: false },
  ],
  validate(fields) {
    checkFields(this.fields, fields);
    if (!oneOf(JWT_PLACES, jwtPlace(fields))) {
      throw invalid('The token is added to the request header or to the query parameters.');
    }
    jwtToken(fields);
  },
  headers(fields): readonly AuthHeader[] {
    if (jwtPlace(fields) !== 'header') return [];
    const prefix = fields['headerPrefix'] ?? BEARER;
    const token = jwtToken(fields);
    return [{ name: 'Authorization', value: prefix === '' ? token : `${prefix} ${token}` }];
  },
  query(fields): readonly AuthQuery[] {
    if (jwtPlace(fields) !== 'queryParam') return [];
    return [{ name: text(fields, 'queryParamKey') || JWT_DEFAULT_QUERY_KEY, value: jwtToken(fields) }];
  },
};

// ---------------------------------------------------------------------------------------------------------------
// ASAP
// ---------------------------------------------------------------------------------------------------------------

const ASAP_DEFAULT_ALGORITHM = 'RS256';
const ASAP_DEFAULT_EXPIRY_SECONDS = 3600;
const DATA_URI_START = 'data:application/pkcs8;kid=';
const DATA_URI_BASE64 = ';base64,';
const BASE64_TEXT = /^[a-zA-Z0-9+/=]+$/;

/** The private key of ASAP: PKCS #8 PEM text, or the data URI of Atlassian's key files, which names its key id. */
function asapKey(raw: string, keyId: string): KeyObject {
  const value = raw.trim().replace(/^"(.*)"$/s, '$1');
  if (!value.startsWith('data:')) return privateKeyFromPem(value);
  const uri = value.replace(/\s+/g, '');
  const marker = uri.indexOf(DATA_URI_BASE64);
  const base64 = uri.slice(marker + DATA_URI_BASE64.length);
  if (!uri.startsWith(DATA_URI_START) || marker < 0 || !BASE64_TEXT.test(base64)) {
    throw invalid('The private key data URI is malformed.');
  }
  if (uri.slice(DATA_URI_START.length, marker) !== keyId) {
    throw invalid('The key id does not match the one in the private key data URI.');
  }
  return privateKeyFromDer(Buffer.from(base64, 'base64'));
}

const seconds = (value: unknown): number => Number.parseInt(String(value), 10) || 0;

/** The claims of the token and the key id: the extra claims win over the fields, as in Postman. */
interface AsapParts {
  readonly keyId: string;
  readonly payload: JsonObject;
}

/** The key id: the one in the extra claims, else the field. */
function asapKeyId(claims: JsonObject, fields: Fields): string {
  const claimed = claims['kid'];
  return typeof claimed === 'string' && claimed !== '' ? claimed : text(fields, 'kid');
}

function asapParts(fields: Fields, context: AuthContext): AsapParts {
  const claims = parseJsonObject(text(fields, 'claims'), 'ASAP claims');
  const issuer = firstSet(claims['iss'], fields['iss']);
  const audience = firstSet(claims['aud'], fields['aud']);
  const keyId = asapKeyId(claims, fields);
  if (keyId === '' || issuer === undefined || audience === undefined) {
    throw invalid('The key id, the issuer and the audience are required.');
  }
  const issuedAt = seconds(claims['iat']) || Math.floor(context.now.getTime() / 1000);
  const lifetime = seconds(fields['exp']) || ASAP_DEFAULT_EXPIRY_SECONDS;
  return {
    keyId,
    payload: {
      ...claims,
      iat: issuedAt,
      iss: issuer,
      sub: firstSet(claims['sub'], fields['sub']) ?? issuer,
      jti: firstSet(claims['jti']) ?? context.nonce,
      aud: audience,
      exp: seconds(claims['exp']) || Math.floor(context.now.getTime() / 1000) + lifetime,
    },
  };
}

/** The ASAP token the fields describe, signed; a field that cannot be used is a typed error. */
function asapToken(fields: Fields, context: AuthContext): string {
  const algorithm = fields['alg'] ?? ASAP_DEFAULT_ALGORITHM;
  if (!oneOf(KEY_ALGORITHMS, algorithm)) throw invalid(`The algorithm "${algorithm}" is not supported.`);
  const { keyId, payload } = asapParts(fields, context);
  const raw = text(fields, 'privateKey');
  if (raw.trim() === '') throw invalid('ASAP needs a private key.');
  const key = asapKey(raw, keyId);
  checkKeyFits(key, algorithm);
  return signToken(algorithm, { kid: keyId }, payload, key);
}

/**
 * ASAP (Atlassian service-to-service authentication): signs a token with a private key and sends it as
 * `Authorization: Bearer <token>`, with a fresh token id and an expiry that default as Postman does (FR-AUTH-13).
 */
export const asapStrategy: AuthStrategy = {
  type: 'asap',
  fields: [
    { name: 'alg', label: 'Algorithm', secret: false },
    { name: 'iss', label: 'Issuer', secret: false },
    { name: 'aud', label: 'Audience', secret: false },
    { name: 'kid', label: 'Key ID', secret: false },
    { name: 'privateKey', label: 'Private key', secret: true, multiline: true },
    { name: 'sub', label: 'Subject', secret: false },
    { name: 'claims', label: 'Additional claims', secret: false, multiline: true },
    { name: 'exp', label: 'Expiry', secret: false },
  ],
  validate(fields) {
    checkFields(this.fields, fields);
    asapToken(fields, { now: new Date(0), nonce: '' });
  },
  headers(fields, context): readonly AuthHeader[] {
    return [{ name: 'Authorization', value: `${BEARER} ${asapToken(fields, context)}` }];
  },
};
