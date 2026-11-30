import type { Environment, Pin, Variable } from '../domain/index.js';

/** A scope that is stored: the globals of a workspace or the variables of a collection (environments have their own store). */
export type ScopeRef =
  | { readonly kind: 'global'; readonly workspaceId: string }
  | { readonly kind: 'collection'; readonly collectionId: string };

export interface ScopeVariableStore {
  /** The variables of the scope; an unknown scope has none. */
  list(scope: ScopeRef): Variable[];
  /** Replaces the variables of the scope. */
  save(scope: ScopeRef, variables: readonly Variable[]): void;
}

/**
 * What identifies the scopes of one request. The workspace and the collection name the stored scopes; the other
 * scopes carry their variables with them (the active environment, the script's local variables, the data of a run).
 */
export interface ScopeContext {
  readonly workspaceId?: string | undefined;
  readonly collectionId?: string | undefined;
  readonly environment?: readonly Variable[] | undefined;
  readonly local?: readonly Variable[] | undefined;
  readonly data?: readonly Variable[] | undefined;
}

export interface EnvironmentStore {
  /** The environments of a workspace in the order they were made. */
  list(workspaceId: string): Environment[];
  get(id: string): Environment | undefined;
  /** Inserts a new environment or replaces the one with the same id. */
  save(environment: Environment): void;
  /** Deletes the environment and the pins that point at it. */
  remove(id: string): void;
  pinOf(collectionId: string): Pin | undefined;
  /** Pins an environment to a collection; undefined removes the pin. */
  setPin(collectionId: string, pin: Pin | undefined): void;
}
