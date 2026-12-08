import { INHERIT, INHERIT_CONFIG, parseAuthConfig, resolveInheritance, type AuthConfig, type AuthSource } from '../domain/index.js';
import type { AuthStore } from './ports.js';
import type { AuthRegistry } from './registry.js';

/** The authorization a send uses, and the element that provides it when it is not the request itself. */
export interface ResolvedAuth {
  readonly config: AuthConfig;
  readonly source: AuthSource;
  /** The id of the folder or collection that provides the config; undefined for the request itself or for nobody. */
  readonly providerId?: string;
}

/** Reads and saves the authorization of requests, folders and collections and resolves what a send uses. */
export class AuthService {
  public constructor(
    private readonly store: AuthStore,
    private readonly registry: AuthRegistry,
  ) {}

  /** The configuration of one element; an element that has none inherits. */
  public get(ownerId: string): AuthConfig {
    return this.store.find(ownerId) ?? INHERIT_CONFIG;
  }

  /** Saves a configuration after checking it; choosing "inherit" removes the stored row. */
  public set(ownerId: string, workspaceId: string, value: unknown): AuthConfig {
    const config = parseAuthConfig(value);
    if (config.type === INHERIT) {
      this.store.remove(ownerId);
      return INHERIT_CONFIG;
    }
    if (config.type !== 'none') this.registry.require(config.type).validate(config.fields);
    this.store.save(ownerId, workspaceId, config);
    return config;
  }

  /**
   * What a send uses: the request's own configuration, or the nearest ancestor that does not inherit. `ancestorIds` is
   * ordered from the parent up to the collection.
   */
  public resolve(own: AuthConfig, ancestorIds: readonly string[]): ResolvedAuth {
    const effective = resolveInheritance(
      own,
      ancestorIds.map((id) => this.store.find(id)),
    );
    const { source } = effective;
    return source.kind === 'ancestor'
      ? { ...effective, providerId: ancestorIds[source.index] as string }
      : effective;
  }
}
