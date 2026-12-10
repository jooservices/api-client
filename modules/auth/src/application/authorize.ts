import { INHERIT, AuthError, type AuthConfig } from '../domain/index.js';
import type { AuthContext, AuthHeader, AuthQuery } from './ports.js';
import type { AuthRegistry } from './registry.js';

/**
 * The headers a configuration adds. `none` and a config that inherits from nobody add nothing; any other type needs
 * its strategy, and a configuration the strategy rejects stops the send with a typed error.
 */
export function authorize(registry: AuthRegistry, config: AuthConfig, context: AuthContext): readonly AuthHeader[] {
  if (config.type === 'none' || config.type === INHERIT) return [];
  const strategy = registry.require(config.type);
  strategy.validate(config.fields);
  return strategy.headers(config.fields, context);
}

/** The query parameters a configuration appends to the URL; the types that send only headers add none. */
export function authorizeQuery(registry: AuthRegistry, config: AuthConfig, context: AuthContext): readonly AuthQuery[] {
  if (config.type === 'none' || config.type === INHERIT) return [];
  const strategy = registry.require(config.type);
  strategy.validate(config.fields);
  return strategy.query?.(config.fields, context) ?? [];
}

/** What the hidden headers view shows for a configuration; a configuration that cannot be sent shows nothing. */
export function previewHeaders(
  registry: AuthRegistry,
  config: AuthConfig,
  context: AuthContext,
): readonly AuthHeader[] {
  try {
    return authorize(registry, config, context);
  } catch (error) {
    if (error instanceof AuthError) return [];
    throw error;
  }
}
