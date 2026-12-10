import type { Router } from '@api-client/ipc';
import {
  Environments,
  InvalidVariableError,
  overviewOf,
  updateCurrentValue,
  withCurrentValue,
  type Resolved,
  type ScopeContext,
  type ScopeRef,
  type Variables,
} from '@api-client/variables';
import { UnknownScopeError } from '@api-client/workspaces';
import type { SendInputMessage } from '../shared/execution-channels.js';
import {
  variablesCheckChannel,
  variablesCreateChannel,
  variablesOverviewChannel,
  variablesScopesChannel,
  variablesSetValueChannel,
} from '../shared/variable-channels.js';

/** A dynamic variable the window can offer while typing `{{$`. */
interface DynamicName {
  readonly name: string;
  readonly description: string;
}

/** The variables of the profile's workspaces, and how a saved request finds its collection. */
export interface VariableServices {
  readonly variables: Variables;
  readonly environments: Environments;
  /** The collection that a saved request belongs to; undefined for a request that is not saved. */
  readonly collectionOf: (elementId: string) => string | undefined;
  /** The dynamic variables that exist; without it none is offered. */
  readonly dynamic?: () => readonly DynamicName[];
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

/** Like the message resolver, and a secret variable gives `mask` instead of its value when a mask is given. */
export function createMaskingResolver(
  services: VariableServices,
): (message: SendInputMessage, mask: string | undefined) => Resolved<SendInputMessage> {
  return (message, mask) =>
    mask === undefined
      ? services.variables.resolveRequest(message, contextOf(services, message))
      : services.variables.resolveRequestMasked(message, contextOf(services, message), mask);
}

/** The stored scope a variable of the given kind lives in for this request; undefined when the request has none. */
function refOf(context: ScopeContext, scope: 'global' | 'collection'): ScopeRef | undefined {
  if (scope === 'global') {
    return context.workspaceId === undefined ? undefined : { kind: 'global', workspaceId: context.workspaceId };
  }
  return context.collectionId === undefined ? undefined : { kind: 'collection', collectionId: context.collectionId };
}

type SetValueOutcome = { readonly ok: true } | { readonly ok: false; readonly problem: 'UNKNOWN' };

/** Changes the current value of the variable that wins for the name: the environment, then the collection, then the globals. */
function setValue(services: VariableServices, where: Where, name: string, value: string): SetValueOutcome {
  const context = contextOf(services, where);
  const environment = services.environments.effective(where.environmentId, context.collectionId);
  const changed = environment === undefined ? undefined : withCurrentValue(environment.variables, name, value);
  if (environment !== undefined && changed !== undefined) {
    services.environments.saveVariables(environment.id, changed);
    return { ok: true };
  }
  for (const kind of ['collection', 'global'] as const) {
    const ref = refOf(context, kind);
    if (ref !== undefined && services.variables.list(ref).some((v) => v.name === name && v.enabled)) {
      updateCurrentValue(services.variables, ref, name, value);
      return { ok: true };
    }
  }
  return { ok: false, problem: 'UNKNOWN' };
}

/** The variable channels: undefined names, scopes, creating a variable, the overview and changing a value. */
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
    const ref = refOf(contextOf(services, where), scope);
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
  router.register(variablesOverviewChannel, (where) => {
    const overview = overviewOf(services.variables, contextOf(services, where));
    return Promise.resolve({
      effective: overview.effective.map((info) => ({ ...info })),
      scopes: overview.scopes.map(({ scope, variables }) => ({ scope, variables: variables.map((v) => ({ ...v })) })),
      dynamic: (services.dynamic?.() ?? []).map(({ name, description }) => ({ name, description })),
    });
  });
  router.register(variablesSetValueChannel, ({ name, value, ...where }) =>
    Promise.resolve(setValue(services, where, name, value)),
  );
}
