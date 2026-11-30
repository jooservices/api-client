import {
  ENVIRONMENT_COLORS,
  copyName,
  isValidEnvironmentName,
  persistAll,
  problemOf,
  resetAll,
  type Environment,
  type EnvironmentColor,
  type Pin,
  type Variable,
  type VariablesProblem,
} from '../domain/index.js';
import type { EnvironmentStore } from './ports.js';

export type InvalidEnvironment = 'NAME_INVALID' | 'NAME_TAKEN' | 'NOT_FOUND' | 'COLOR_INVALID' | VariablesProblem;

export class InvalidEnvironmentError extends Error {
  public constructor(public readonly problem: InvalidEnvironment) {
    super(`The environment is not valid: ${problem}.`);
    this.name = 'InvalidEnvironmentError';
  }
}

export interface EnvironmentDependencies {
  readonly store: EnvironmentStore;
  readonly newId: () => string;
}

/** The environments of a workspace: create, rename, duplicate, delete, colour, variables, and pinning to collections. */
export class Environments {
  public constructor(private readonly deps: EnvironmentDependencies) {}

  public list(workspaceId: string): Environment[] {
    return this.deps.store.list(workspaceId);
  }

  public get(id: string): Environment | undefined {
    return this.deps.store.get(id);
  }

  public create(workspaceId: string, name: string, color: EnvironmentColor = 'none'): Environment {
    this.requireFreeName(workspaceId, name);
    const environment: Environment = {
      id: this.deps.newId(),
      workspaceId,
      name: name.trim(),
      color,
      protected: false,
      variables: [],
    };
    this.deps.store.save(environment);
    return environment;
  }

  public rename(id: string, name: string): Environment {
    const current = this.require(id);
    this.requireFreeName(current.workspaceId, name, id);
    return this.replace({ ...current, name: name.trim() });
  }

  public setColor(id: string, color: string): Environment {
    if (!ENVIRONMENT_COLORS.some((known) => known === color)) throw new InvalidEnvironmentError('COLOR_INVALID');
    return this.replace({ ...this.require(id), color: color as EnvironmentColor });
  }

  public setProtected(id: string, value: boolean): Environment {
    return this.replace({ ...this.require(id), protected: value });
  }

  /** A copy with the same colour, protection and variables and a name that is free. */
  public duplicate(id: string): Environment {
    const current = this.require(id);
    const taken = new Set(this.deps.store.list(current.workspaceId).map((other) => other.name.toLowerCase()));
    const copy: Environment = { ...current, id: this.deps.newId(), name: copyName(current.name, taken) };
    this.deps.store.save(copy);
    return copy;
  }

  /** Deletes the environment and returns it as it was. */
  public remove(id: string): Environment {
    const removed = this.require(id);
    this.deps.store.remove(id);
    return removed;
  }

  /** Replaces the variables of the environment; the table must have valid names that no two rows share. */
  public saveVariables(id: string, variables: readonly Variable[]): Environment {
    const problem = problemOf(variables);
    if (problem !== undefined) throw new InvalidEnvironmentError(problem);
    return this.replace({ ...this.require(id), variables });
  }

  public persistAll(id: string): Environment {
    const current = this.require(id);
    return this.replace({ ...current, variables: persistAll(current.variables) });
  }

  public resetAll(id: string): Environment {
    const current = this.require(id);
    return this.replace({ ...current, variables: resetAll(current.variables) });
  }

  public pinOf(collectionId: string): Pin | undefined {
    return this.deps.store.pinOf(collectionId);
  }

  /** Pins an environment to a collection, or removes the pin when `environmentId` is undefined. */
  public pin(collectionId: string, environmentId: string | undefined, isDefault = false): Pin | undefined {
    if (environmentId === undefined) {
      this.deps.store.setPin(collectionId, undefined);
      return undefined;
    }
    this.require(environmentId);
    const pin: Pin = { environmentId, isDefault };
    this.deps.store.setPin(collectionId, pin);
    return pin;
  }

  /** The environment a request uses: the one pinned to its collection wins over the one the selector shows. */
  public effective(selectedId: string | undefined, collectionId: string | undefined): Environment | undefined {
    const pinned = collectionId === undefined ? undefined : this.deps.store.pinOf(collectionId);
    const id = pinned?.environmentId ?? selectedId;
    return id === undefined ? undefined : this.deps.store.get(id);
  }

  private require(id: string): Environment {
    const found = this.deps.store.get(id);
    if (found === undefined) throw new InvalidEnvironmentError('NOT_FOUND');
    return found;
  }

  private replace(environment: Environment): Environment {
    this.deps.store.save(environment);
    return environment;
  }

  /** The name must have text and no other environment of the workspace may have it (letter case does not count). */
  private requireFreeName(workspaceId: string, name: string, exceptId?: string): void {
    if (!isValidEnvironmentName(name)) throw new InvalidEnvironmentError('NAME_INVALID');
    const wanted = name.trim().toLowerCase();
    const taken = this.deps.store
      .list(workspaceId)
      .some((other) => other.id !== exceptId && other.name.toLowerCase() === wanted);
    if (taken) throw new InvalidEnvironmentError('NAME_TAKEN');
  }
}
