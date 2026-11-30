import type { EnvironmentColorName } from './api.js';

const HEX: Readonly<Record<EnvironmentColorName, string | undefined>> = {
  none: undefined,
  red: '#d93025',
  orange: '#e8710a',
  yellow: '#f9ab00',
  green: '#188038',
  blue: '#1a73e8',
  purple: '#8430ce',
  pink: '#d01884',
};

/** The CSS colour of an environment colour; "none" has none. */
export function colorOf(color: EnvironmentColorName): string | undefined {
  return HEX[color];
}
