import { AuthError } from '../domain/index.js';
import type { AuthHeader, AuthQuery, AuthStrategy, FieldSpec } from './ports.js';
import { AuthRegistry } from './registry.js';

/** A header value must stay on one line; a line break would let a field add headers of its own. */
const hasLineBreak = (value: string): boolean => /[\r\n]/.test(value);

/** The check every strategy shares: only the fields of the type, and values that can be sent in a header. */
export function checkFields(specs: readonly FieldSpec[], fields: Readonly<Record<string, string>>): void {
  for (const [name, value] of Object.entries(fields)) {
    if (!specs.some((spec) => spec.name === name)) {
      throw new AuthError('INVALID_CONFIG', `The field "${name}" does not belong to this authorization type.`);
    }
    if (hasLineBreak(value)) {
      throw new AuthError('INVALID_CONFIG', `The field "${name}" must be on one line.`);
    }
  }
}

/** Bearer Token: `Authorization: Bearer <token>`. */
export const bearerStrategy: AuthStrategy = {
  type: 'bearer',
  fields: [{ name: 'token', label: 'Token', secret: true }],
  validate(fields) {
    checkFields(this.fields, fields);
  },
  headers(fields): readonly AuthHeader[] {
    return [{ name: 'Authorization', value: `Bearer ${fields['token'] ?? ''}` }];
  },
};

const text = (fields: Readonly<Record<string, string>>, name: string): string => fields[name] ?? '';

/** Basic Auth: `Authorization: Basic base64(username:password)`, the text encoded as UTF-8. */
export const basicStrategy: AuthStrategy = {
  type: 'basic',
  fields: [
    { name: 'username', label: 'Username', secret: false },
    { name: 'password', label: 'Password', secret: true },
  ],
  validate(fields) {
    checkFields(this.fields, fields);
  },
  headers(fields): readonly AuthHeader[] {
    const credentials = `${text(fields, 'username')}:${text(fields, 'password')}`;
    return [{ name: 'Authorization', value: `Basic ${Buffer.from(credentials, 'utf8').toString('base64')}` }];
  },
};

/** Where an API key goes: the value of the field `in`. */
const API_KEY_PLACES = ['header', 'query'] as const;
const API_KEY_DEFAULT_PLACE = 'header';

/** The characters an HTTP header name may have (RFC 9110 token). */
const HEADER_NAME = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

const placeOf = (fields: Readonly<Record<string, string>>): string => fields['in'] ?? API_KEY_DEFAULT_PLACE;

/** API Key: the key and its value in a header, or as a query parameter of the URL (FR-AUTH-02-1). */
export const apiKeyStrategy: AuthStrategy = {
  type: 'apikey',
  fields: [
    { name: 'key', label: 'Key', secret: false },
    { name: 'value', label: 'Value', secret: true },
    { name: 'in', label: 'Add to', secret: false },
  ],
  validate(fields) {
    checkFields(this.fields, fields);
    const place = placeOf(fields);
    if (!API_KEY_PLACES.some((known) => known === place)) {
      throw new AuthError('INVALID_CONFIG', 'The key is added to the header or to the query parameters.');
    }
    const key = text(fields, 'key');
    if (key === '') throw new AuthError('INVALID_CONFIG', 'The key needs a name.');
    if (place === 'header' && !HEADER_NAME.test(key)) {
      throw new AuthError('INVALID_CONFIG', 'The key is not a valid header name.');
    }
  },
  headers(fields): readonly AuthHeader[] {
    return placeOf(fields) === 'header' ? [{ name: text(fields, 'key'), value: text(fields, 'value') }] : [];
  },
  query(fields): readonly AuthQuery[] {
    return placeOf(fields) === 'query' ? [{ name: text(fields, 'key'), value: text(fields, 'value') }] : [];
  },
};

/** The registry with every strategy that is implemented; each story of the authorization types adds its own. */
export function defaultAuthRegistry(): AuthRegistry {
  return new AuthRegistry().register(apiKeyStrategy).register(basicStrategy).register(bearerStrategy);
}
