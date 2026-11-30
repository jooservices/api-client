import {
  PRECEDENCE,
  describeFound,
  withCurrentValue,
  type ScopeKind,
  type Variable,
  type VariableInfo,
} from '../domain/index.js';
import type { ScopeContext, ScopeRef } from './ports.js';
import type { Variables } from './variables.js';

/** The variables of one scope, for the "All variables" list. */
export interface ScopeListing {
  readonly scope: ScopeKind;
  readonly variables: readonly Variable[];
}

/** Everything the window needs to show variables: the winning value of each name and the variables of each scope. */
export interface Overview {
  readonly effective: VariableInfo[];
  readonly scopes: ScopeListing[];
}

export class UnknownVariableError extends Error {
  public constructor(public readonly variableName: string) {
    super(`No enabled variable is called "${variableName}" in that scope.`);
    this.name = 'UnknownVariableError';
  }
}

function stored(variables: Variables, context: ScopeContext): Record<ScopeKind, readonly Variable[]> {
  const listed = (ref: ScopeRef | undefined): readonly Variable[] => (ref === undefined ? [] : variables.list(ref));
  return {
    local: context.local ?? [],
    data: context.data ?? [],
    environment: context.environment ?? [],
    collection: listed(
      context.collectionId === undefined ? undefined : { kind: 'collection', collectionId: context.collectionId },
    ),
    global: listed(
      context.workspaceId === undefined ? undefined : { kind: 'global', workspaceId: context.workspaceId },
    ),
  };
}

/** The winning value of every name (strongest scope first) and the non-empty scopes in order of precedence. */
export function overviewOf(variables: Variables, context: ScopeContext): Overview {
  const byScope = stored(variables, context);
  return {
    effective: variables
      .chainFor(context)
      .effective()
      .map((found) => describeFound(found)),
    scopes: PRECEDENCE.filter((scope) => byScope[scope].length > 0).map((scope) => ({
      scope,
      variables: byScope[scope],
    })),
  };
}

/** Changes the current value of a variable of a stored scope; the initial value is kept. */
export function updateCurrentValue(variables: Variables, scope: ScopeRef, name: string, value: string): Variable[] {
  const changed = withCurrentValue(variables.list(scope), name, value);
  if (changed === undefined) throw new UnknownVariableError(name);
  return variables.replace(scope, changed);
}
