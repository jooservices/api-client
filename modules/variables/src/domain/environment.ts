import type { Variable } from './variable.js';

export const ENVIRONMENT_COLORS = ['none', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'] as const;
export type EnvironmentColor = (typeof ENVIRONMENT_COLORS)[number];

export const MAX_ENVIRONMENT_NAME = 100;

export interface Environment {
  readonly id: string;
  readonly workspaceId: string;
  readonly name: string;
  readonly color: EnvironmentColor;
  /** A protected environment asks before a request that writes data is sent (FR-SAFE-01). */
  readonly protected: boolean;
  readonly variables: readonly Variable[];
}

/** An environment pinned to a collection: its requests use it whatever the selector says. */
export interface Pin {
  readonly environmentId: string;
  /** The pinned environment is also the one the selector shows when the collection is opened. */
  readonly isDefault: boolean;
}

/** A name has text and is not longer than the limit; surrounding white space does not count. */
export function isValidEnvironmentName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_ENVIRONMENT_NAME;
}

/** The name for a copy: "Staging copy", then "Staging copy 2", the first one that no other environment has. */
export function copyName(name: string, taken: ReadonlySet<string>): string {
  const base = `${name} copy`;
  if (!taken.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} ${String(n)}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}
