import { REFERENCE_PATTERN } from './resolver.js';

/** The text without the `{{name}}` references of one variable; references to other names stay as they are. */
export function withoutReference(text: string, name: string): string {
  return text.replace(REFERENCE_PATTERN, (reference: string, found: string) => (found === name ? '' : reference));
}
