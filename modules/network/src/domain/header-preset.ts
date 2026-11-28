export interface PresetHeader {
  readonly key: string;
  readonly value: string;
}

/** A named set of headers that can be added to a request in one step. */
export interface HeaderPreset {
  readonly id: string;
  readonly name: string;
  readonly headers: readonly PresetHeader[];
}

export type PresetProblem = 'NAME_EMPTY' | 'NAME_TOO_LONG' | 'NAME_TAKEN' | 'NO_HEADERS' | 'HEADER_NAME_INVALID';

export class InvalidPresetError extends Error {
  public constructor(public readonly problem: PresetProblem) {
    super(`The header preset is not valid: ${problem}.`);
    this.name = 'InvalidPresetError';
  }
}

/** The characters of an HTTP token (RFC 9110 section 5.6.2). */
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

export const MAX_NAME_LENGTH = 100;

/** Checks a preset before it is stored; `taken` lists the other names of the profile. */
export function validatePreset(
  name: string,
  headers: readonly PresetHeader[],
  taken: readonly string[],
): { readonly name: string; readonly headers: readonly PresetHeader[] } {
  const trimmed = name.trim();
  if (trimmed === '') throw new InvalidPresetError('NAME_EMPTY');
  if (trimmed.length > MAX_NAME_LENGTH) throw new InvalidPresetError('NAME_TOO_LONG');
  if (taken.some((other) => other.toLowerCase() === trimmed.toLowerCase())) throw new InvalidPresetError('NAME_TAKEN');
  const cleaned = headers
    .map((header) => ({ key: header.key.trim(), value: header.value }))
    .filter((header) => header.key !== '');
  if (cleaned.length === 0) throw new InvalidPresetError('NO_HEADERS');
  if (cleaned.some((header) => !TOKEN.test(header.key))) throw new InvalidPresetError('HEADER_NAME_INVALID');
  return { name: trimmed, headers: cleaned };
}
