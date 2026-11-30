import type { Router } from '@api-client/ipc';
import {
  InvalidEnvironmentError,
  InvalidVariableError,
  type Environment,
  type EnvironmentColor,
  type ScopeRef,
  type Variable,
} from '@api-client/variables';
import { UnknownScopeError } from '@api-client/workspaces';
import type { z } from 'zod';
import {
  environmentPinChannel,
  environmentPinOfChannel,
  environmentsChangeChannel,
  environmentsListChannel,
  scopeSaveChannel,
  scopeVariablesChannel,
} from '../shared/environment-channels.js';
import type { VariableServices } from './variables-ipc.js';

type Change = z.infer<typeof environmentsChangeChannel.request>;
type Problem = 'NAME_INVALID' | 'NAME_TAKEN' | 'NOT_FOUND' | 'COLOR_INVALID' | 'NO_SCOPE';
interface Failure {
  readonly ok: false;
  readonly problem: Problem;
}

const fail = (problem: Problem): Failure => ({ ok: false, problem });

/** An environment as the channels carry it: plain arrays instead of read-only ones. */
const plain = (environment: Environment): Omit<Environment, 'variables'> & { variables: Variable[] } => ({
  ...environment,
  variables: [...environment.variables],
});

/** What a refused change reports; anything else is a bug and goes on. */
function refused(error: unknown): Failure {
  if (error instanceof InvalidEnvironmentError || error instanceof InvalidVariableError) return fail(error.problem);
  if (error instanceof UnknownScopeError) return fail('NO_SCOPE');
  throw error;
}

function attempt<T extends object>(action: () => T): T | Failure {
  try {
    return action();
  } catch (error) {
    return refused(error);
  }
}

interface Touched {
  readonly workspaceId: string;
  /** The environment that was made or changed; none when one was deleted. */
  readonly changedId: string | undefined;
}

const touched = (environment: Environment): Touched => ({
  workspaceId: environment.workspaceId,
  changedId: environment.id,
});

/** Carries out one change and says which workspace and environment it concerned. */
function apply(services: VariableServices, change: Change): Touched {
  const { environments } = services;
  switch (change.action) {
    case 'create':
      return touched(
        environments.create(change.workspaceId, change.name, change.color as EnvironmentColor | undefined),
      );
    case 'rename':
      return touched(environments.rename(change.id, change.name));
    case 'color':
      return touched(environments.setColor(change.id, change.color));
    case 'protected':
      return touched(environments.setProtected(change.id, change.value));
    case 'duplicate':
      return touched(environments.duplicate(change.id));
    case 'saveVariables':
      return touched(environments.saveVariables(change.id, change.variables));
    case 'persistAll':
      return touched(environments.persistAll(change.id));
    case 'resetAll':
      return touched(environments.resetAll(change.id));
    case 'remove':
      return { workspaceId: environments.remove(change.id).workspaceId, changedId: undefined };
  }
}

/** The scope of the globals or of the collection of the saved request, when the window knows it. */
function scopeRef(
  services: VariableServices,
  where: { workspaceId?: string | undefined; elementId?: string | undefined },
  scope: 'global' | 'collection',
): ScopeRef | undefined {
  if (scope === 'global')
    return where.workspaceId === undefined ? undefined : { kind: 'global', workspaceId: where.workspaceId };
  const collectionId = where.elementId === undefined ? undefined : services.collectionOf(where.elementId);
  return collectionId === undefined ? undefined : { kind: 'collection', collectionId };
}

/** The channels of the environments, their pins, and the table of the globals and of a collection's variables. */
export function registerEnvironmentChannels(router: Router, services: VariableServices): void {
  const { environments, variables } = services;
  router.register(environmentsListChannel, ({ workspaceId }) =>
    Promise.resolve({ environments: environments.list(workspaceId).map(plain) }),
  );
  router.register(environmentsChangeChannel, (change) =>
    Promise.resolve(
      attempt(() => {
        const done = apply(services, change);
        return {
          ok: true as const,
          environments: environments.list(done.workspaceId).map(plain),
          ...(done.changedId === undefined ? {} : { changedId: done.changedId }),
        };
      }),
    ),
  );
  router.register(environmentPinChannel, ({ collectionId, environmentId, isDefault }) =>
    Promise.resolve(
      attempt(() => {
        const pin = environments.pin(collectionId, environmentId, isDefault ?? false);
        return { ok: true as const, ...(pin === undefined ? {} : { pin }) };
      }),
    ),
  );
  router.register(environmentPinOfChannel, ({ elementId }) => {
    const collectionId = services.collectionOf(elementId);
    const pin = collectionId === undefined ? undefined : environments.pinOf(collectionId);
    return Promise.resolve(pin === undefined ? {} : { pin });
  });
  router.register(scopeVariablesChannel, ({ scope, action, ...where }) => {
    const ref = scopeRef(services, where, scope);
    if (ref === undefined) return Promise.resolve(fail('NO_SCOPE'));
    return Promise.resolve(
      attempt(() => {
        const list: Variable[] =
          action === 'get'
            ? variables.list(ref)
            : action === 'persistAll'
              ? variables.persistAll(ref)
              : variables.resetAll(ref);
        return { ok: true as const, variables: list };
      }),
    );
  });
  router.register(scopeSaveChannel, ({ scope, variables: table, ...where }) => {
    const ref = scopeRef(services, where, scope);
    if (ref === undefined) return Promise.resolve(fail('NO_SCOPE'));
    return Promise.resolve(attempt(() => ({ ok: true as const, variables: variables.replace(ref, table) })));
  });
}
