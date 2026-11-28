import { WorkspaceError } from './errors.js';

export const MAX_NAME_LENGTH = 80;

/** The trimmed name, or an error naming what is wrong with it. */
export function cleanName(name: string): string {
  const trimmed = name.trim();
  if (trimmed === '') throw new WorkspaceError('NAME_REQUIRED', 'A workspace needs a name.');
  if (trimmed.length > MAX_NAME_LENGTH) {
    throw new WorkspaceError('NAME_TOO_LONG', `A workspace name has at most ${String(MAX_NAME_LENGTH)} characters.`);
  }
  return trimmed;
}

/** Tags are trimmed, lower-cased, without empty values or duplicates. */
export function cleanTags(tags: readonly string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter((tag) => tag !== ''))];
}

/** The first free name for a copy: "Name copy", "Name copy 2", ... */
export function copyName(name: string, taken: (candidate: string) => boolean): string {
  const base = `${name} copy`;
  if (!taken(base)) return base;
  let candidate = base;
  for (let n = 2; taken(candidate); n += 1) candidate = `${base} ${String(n)}`;
  return candidate;
}
