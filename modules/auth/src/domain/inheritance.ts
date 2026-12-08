import { NO_AUTH_CONFIG, inherits, type AuthConfig } from './auth-config.js';

/** Who provides the authorization of a send: the request itself, an ancestor (0 is the nearest parent), or nobody. */
export type AuthSource =
  | { readonly kind: 'own' }
  | { readonly kind: 'ancestor'; readonly index: number }
  | { readonly kind: 'none' };

export interface EffectiveAuth {
  readonly config: AuthConfig;
  readonly source: AuthSource;
}

/**
 * A config that inherits takes the nearest ancestor that does not; `chain` is ordered from the parent up to the
 * collection. When every level inherits, nothing provides auth and the request is sent without it.
 */
export function resolveInheritance(own: AuthConfig, chain: readonly (AuthConfig | undefined)[]): EffectiveAuth {
  if (!inherits(own)) return { config: own, source: { kind: 'own' } };
  const index = chain.findIndex((level) => level !== undefined && !inherits(level));
  const found = chain[index];
  if (found === undefined) return { config: NO_AUTH_CONFIG, source: { kind: 'none' } };
  return { config: found, source: { kind: 'ancestor', index } };
}
