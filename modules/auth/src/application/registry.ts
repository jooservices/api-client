import { AUTH_TYPES, AuthError, type AuthConfig, type AuthTypeInfo } from '../domain/index.js';
import type { AuthStrategy } from './ports.js';

/** What the secret fields show instead of their value. */
export const MASK = '••••••';

/** An entry of the dropdown and whether a strategy can already produce what it sends. */
export interface AuthTypeEntry extends AuthTypeInfo {
  readonly available: boolean;
}

/** The strategy of every authorization type that is implemented; the types without one are listed but not usable. */
export class AuthRegistry {
  private readonly strategies = new Map<string, AuthStrategy>();

  public register(strategy: AuthStrategy): this {
    this.strategies.set(strategy.type, strategy);
    return this;
  }

  public find(type: string): AuthStrategy | undefined {
    return this.strategies.get(type);
  }

  /** The strategy of a type; `none` and `inherit` have none because they send nothing. */
  public require(type: string): AuthStrategy {
    const strategy = this.strategies.get(type);
    if (strategy !== undefined) return strategy;
    const known = AUTH_TYPES.some((entry) => entry.id === type);
    throw new AuthError(known ? 'NOT_AVAILABLE' : 'UNKNOWN_TYPE', `The authorization type "${type}" is not available.`);
  }

  /** The dropdown: every type of the business requirements, each marked as available or not. */
  public catalogue(): readonly AuthTypeEntry[] {
    return AUTH_TYPES.map((entry) => ({
      ...entry,
      available: this.strategies.has(entry.id) || entry.id === 'none' || entry.inheritOnly === true,
    }));
  }

  /** The config with every secret field replaced by the mask, for events and the Console. */
  public mask(config: AuthConfig): AuthConfig {
    const strategy = this.strategies.get(config.type);
    if (strategy === undefined) return config;
    const secret = new Set(strategy.fields.filter((field) => field.secret).map((field) => field.name));
    return {
      type: config.type,
      fields: Object.fromEntries(
        Object.entries(config.fields).map(([name, value]) => [name, secret.has(name) && value !== '' ? MASK : value]),
      ),
    };
  }
}
