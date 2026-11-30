import type { Router } from '@api-client/ipc';
import {
  Environments,
  InvalidVariableError,
  type Resolved,
  type ScopeContext,
  type ScopeRef,
  type Variables,
} from '@api-client/variables';
import { UnknownScopeError } from '@api-client/workspaces';
import type { SendInputMessage } from '../shared/execution-channels.js';
import { variablesCheckChannel, variablesCreateChannel, variablesScopesChannel } from '../shared/variable-channels.js';

/** The variables of the profile's workspaces, and how a saved request finds its collection. */
export interface VariableServices {
  readonly variables: Variables;
  readonly environments: Environments;
  /** The collection that a saved request belongs to; undefined for a request that is not saved. */
  readonly collectionOf: (elementId: string) => string | undefined;
}

interface Where {
  readonly workspaceId?: string | undefined;
  readonly elementId?: string | undefined;
  /** The environment the selector shows; the one pinned to the collection takes its place. */
  readonly environmentId?: string | undefined;
}

/** The scopes of a request that was sent from the given workspace and saved request. */
function contextOf(services: VariableServices, where: Where): ScopeContext {
  const collectionId = where.elementId === undefined ? undefined : services.collectionOf(where.elementId);
  return {
    workspaceId: where.workspaceId,
    collectionId,
    environment: services.environments.effective(where.environmentId, collectionId)?.variables,
  };
}

/** Substitutes the variables in everything a request holds; what has no value stays as written and is reported. */
export function createMessageResolver(
  services: VariableServices,
): (message: SendInputMessage) => Resolved<SendInputMessage> {
  return (message) => services.variables.resolveRequest(message, contextOf(services, message));
}

/** The variable channels: which names are undefined, which scopes a variable can go in, and creating one. */
export function registerVariableChannels(router: Router, services: VariableServices): void {
  router.register(variablesCheckChannel, ({ texts, ...where }) =>
    Promise.resolve({ undefinedNames: services.variables.undefinedIn(texts, contextOf(services, where)) }),
  );
  router.register(variablesScopesChannel, (where) => {
    const context = contextOf(services, where);
    return Promise.resolve({
      global: context.workspaceId !== undefined,
      collection: context.collectionId !== undefined,
    });
  });
  router.register(variablesCreateChannel, ({ scope, name, value, ...where }) => {
    const context = contextOf(services, where);
    const ref: ScopeRef | undefined =
      scope === 'global'
        ? context.workspaceId === undefined
          ? undefined
          : { kind: 'global', workspaceId: context.workspaceId }
        : context.collectionId === undefined
          ? undefined
          : { kind: 'collection', collectionId: context.collectionId };
    if (ref === undefined) return Promise.resolve({ ok: false as const, problem: 'NO_SCOPE' as const });
    try {
      return Promise.resolve({ ok: true as const, variable: { ...services.variables.create(ref, name, value) } });
    } catch (error) {
      if (error instanceof InvalidVariableError) return Promise.resolve({ ok: false as const, problem: error.problem });
      if (error instanceof UnknownScopeError)
        return Promise.resolve({ ok: false as const, problem: 'NO_SCOPE' as const });
      throw error;
    }
  });
}
