import { constants, createHmac, createPrivateKey, sign, type AsymmetricKeyDetails, type KeyObject } from 'node:crypto';
import { AuthError } from '../domain/index.js';

/** The algorithms that sign with a shared secret (JWT Bearer only). */
export const SECRET_ALGORITHMS = ['HS256', 'HS384', 'HS512'] as const;

/** The algorithms that sign with a private key: RSA PKCS #1 v1.5, RSA-PSS and ECDSA, each with SHA-256, 384 or 512. */
export const KEY_ALGORITHMS = [
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'PS384',
  'PS512',
  'ES256',
  'ES384',
  'ES512',
] as const;

/** A JSON object of a form field: the header of a token, its payload or its extra claims. */
export type JsonObject = Readonly<Record<string, unknown>>;

const MIN_RSA_BITS = 2048;

/** The curve each ECDSA algorithm needs (RFC 7518 section 3.4). */
const CURVES: Readonly<Record<string, string>> = {
  ES256: 'prime256v1',
  ES384: 'secp384r1',
  ES512: 'secp521r1',
};

const PEM_BEGIN = '-----BEGIN PRIVATE KEY-----';
const PEM_END = '-----END PRIVATE KEY-----';

/** What a key reports when it is not an asymmetric key. */
const NO_DETAILS: AsymmetricKeyDetails = {};

const invalid = (message: string): AuthError => new AuthError('INVALID_CONFIG', message);

/** Reads a field that holds a JSON object; an empty field is an empty object. */
export function parseJsonObject(text: string, label: string): JsonObject {
  const trimmed = text.trim();
  if (trimmed === '') return {};
  let value: unknown;
  try {
    value = JSON.parse(trimmed);
  } catch {
    throw invalid(`The ${label} is not valid JSON.`);
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw invalid(`The ${label} must be a JSON object.`);
  }
  return value as JsonObject;
}

/** A private key from the DER bytes of a PKCS #8 structure. */
export function privateKeyFromDer(der: Buffer): KeyObject {
  try {
    return createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
  } catch {
    throw invalid('The private key is not a valid PKCS #8 key.');
  }
}

/** A private key from PKCS #8 PEM text; the line breaks may be missing, as when the text was pasted on one line. */
export function privateKeyFromPem(text: string): KeyObject {
  const pem = text.trim();
  if (!pem.startsWith(PEM_BEGIN) || !pem.endsWith(PEM_END)) {
    throw invalid('The private key must be PEM text of a PKCS #8 key.');
  }
  const body = pem.slice(PEM_BEGIN.length, pem.length - PEM_END.length).replace(/\s+/g, '');
  return privateKeyFromDer(Buffer.from(body, 'base64'));
}

/** Refuses a key that cannot sign with the algorithm: another kind of key, a weak RSA key or the wrong curve. */
export function checkKeyFits(key: KeyObject, algorithm: string): void {
  const { namedCurve, modulusLength = 0 } = key.asymmetricKeyDetails ?? NO_DETAILS;
  if (algorithm.startsWith('ES')) {
    if (key.asymmetricKeyType !== 'ec' || namedCurve !== CURVES[algorithm]) {
      throw invalid(`${algorithm} needs an EC private key on its own curve.`);
    }
    return;
  }
  const rsaTypes = algorithm.startsWith('PS') ? ['rsa', 'rsa-pss'] : ['rsa'];
  if (!rsaTypes.includes(key.asymmetricKeyType ?? '')) throw invalid(`${algorithm} needs an RSA private key.`);
  if (modulusLength < MIN_RSA_BITS) throw invalid(`The RSA key must have at least ${String(MIN_RSA_BITS)} bits.`);
}

/** The signature of the signing input; each family of algorithms signs its own way. */
function signature(algorithm: string, input: Buffer, key: Buffer | KeyObject): Buffer {
  const hash = `sha${algorithm.slice(2)}`;
  switch (algorithm.slice(0, 2)) {
    case 'HS':
      return createHmac(hash, key).update(input).digest();
    case 'PS':
      return sign(hash, input, {
        key: key as KeyObject,
        padding: constants.RSA_PKCS1_PSS_PADDING,
        saltLength: constants.RSA_PSS_SALTLEN_DIGEST,
      });
    case 'ES':
      return sign(hash, input, { key: key as KeyObject, dsaEncoding: 'ieee-p1363' });
    default:
      return sign(hash, input, key);
  }
}

const encode = (value: Buffer | string): string => Buffer.from(value).toString('base64url');

/** A JSON Web Token in compact form: the header with `alg` set to the algorithm, the payload and the signature. */
export function signToken(algorithm: string, header: JsonObject, payload: JsonObject, key: Buffer | KeyObject): string {
  const input = `${encode(JSON.stringify({ ...header, alg: algorithm }))}.${encode(JSON.stringify(payload))}`;
  try {
    return `${input}.${encode(signature(algorithm, Buffer.from(input), key))}`;
  } catch {
    throw invalid(`The key cannot sign with ${algorithm}.`);
  }
}
