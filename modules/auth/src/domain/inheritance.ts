import { NO_AUTH_CONFIG, inherits, type AuthConfig } from './auth-config.js';

/** Who provides the authorization of a send: the request itself, an ancestor (0 is the nearest parent), or nobody. */
export type AuthSource =
  | { readonly kind: 'own' }
  | { readonly kind: 'ancestor'; readonly index: number; readonly id: string }
  | { readonly kind: 'none' };

export interface EffectiveAuth {
  readonly config: AuthConfig;
  readonly source: AuthSource;
}

/** A folder or collection above the request and what it stores; an element that stores nothing has no config. */
export interface AuthLevel {
  readonly id: string;
  readonly config: AuthConfig | undefined;
}

/**
 * A config that inherits takes the nearest ancestor that does not; `chain` is ordered from the parent up to the
 * collection. When every level inherits, nothing provides auth and the request is sent without it.
 */
export function resolveInheritance(own: AuthConfig, chain: readonly AuthLevel[]): EffectiveAuth {
  if (!inherits(own)) return { config: own, source: { kind: 'own' } };
  for (const [index, level] of chain.entries()) {
    if (level.config !== undefined && !inherits(level.config)) {
      return { config: level.config, source: { kind: 'ancestor', index, id: level.id } };
    }
  }
  return { config: NO_AUTH_CONFIG, source: { kind: 'none' } };
}
