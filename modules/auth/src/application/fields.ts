import { AuthError } from '../domain/index.js';
import type { FieldSpec } from './ports.js';

/** A header value must stay on one line; a line break would let a field add headers of its own. */
const hasLineBreak = (value: string): boolean => /[\r\n]/.test(value);

/**
 * The check every strategy shares: only the fields of the type, and values that can be sent in a header. A field
 * declared `multiline` (a key or a JSON text) is never sent as it is, so it may span lines.
 */
export function checkFields(specs: readonly FieldSpec[], fields: Readonly<Record<string, string>>): void {
  for (const [name, value] of Object.entries(fields)) {
    const spec = specs.find((candidate) => candidate.name === name);
    if (spec === undefined) {
      throw new AuthError('INVALID_CONFIG', `The field "${name}" does not belong to this authorization type.`);
    }
    if (spec.multiline !== true && hasLineBreak(value)) {
      throw new AuthError('INVALID_CONFIG', `The field "${name}" must be on one line.`);
    }
  }
}
