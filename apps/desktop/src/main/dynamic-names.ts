import type { DynamicName } from './variables-ipc.js';

/**
 * The dynamic variables offered while typing `{{$`. Their values are made when the request is sent; this list is only
 * what the editors suggest and describe.
 */
export const DYNAMIC_NAMES: readonly DynamicName[] = [
  { name: '$guid', description: 'A new random UUID' },
  { name: '$timestamp', description: 'The current time in seconds since 1970' },
  { name: '$isoTimestamp', description: 'The current time as an ISO 8601 text' },
  { name: '$randomInt', description: 'A random whole number from 0 to 1000' },
];

/** The provider the variable services take. */
export const dynamicNames = (): readonly DynamicName[] => DYNAMIC_NAMES;
