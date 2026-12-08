import { AuthError } from '../domain/index.js';
import type { AuthHeader, AuthStrategy, FieldSpec } from './ports.js';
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

/** The registry with every strategy that is implemented; each story of the authorization types adds its own. */
export function defaultAuthRegistry(): AuthRegistry {
  return new AuthRegistry().register(bearerStrategy);
}
