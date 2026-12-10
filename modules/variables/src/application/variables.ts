import {
  ScopeChain,
  persistAll,
  problemOf,
  resetAll,
  isValidVariableName,
  newVariable,
  resolveText,
  resolveTree,
  type DynamicVariableProvider,
  type Resolved,
  type Variable,
} from '../domain/index.js';
import type { ScopeContext, ScopeRef, ScopeVariableStore } from './ports.js';

export type InvalidVariable = 'NAME_INVALID' | 'NAME_TAKEN';

export class InvalidVariableError extends Error {
  public constructor(public readonly problem: InvalidVariable) {
    super(`The variable is not valid: ${problem}.`);
    this.name = 'InvalidVariableError';
  }
}

/** The variables of every scope of a request, and the resolving of what the request holds. */
export class Variables {
  public constructor(
    private readonly store: ScopeVariableStore,
    private readonly dynamic?: DynamicVariableProvider,
  ) {}

  /** The scopes of a request in order of precedence; a stored scope without an id in the context is empty. */
  public chainFor(context: ScopeContext): ScopeChain {
    const stored = (scope: ScopeRef | undefined): readonly Variable[] =>
      scope === undefined ? [] : this.store.list(scope);
    return new ScopeChain({
      local: context.local ?? [],
      data: context.data ?? [],
      environment: context.environment ?? [],
      collection: stored(
        context.collectionId === undefined ? undefined : { kind: 'collection', collectionId: context.collectionId },
      ),
      global: stored(
        context.workspaceId === undefined ? undefined : { kind: 'global', workspaceId: context.workspaceId },
      ),
    });
  }

  /** Substitutes every `{{name}}` in the strings of a request (URL, headers, body, file paths, settings). */
  public resolveRequest<T>(request: T, context: ScopeContext): Resolved<T> {
    return resolveTree(request, this.chainFor(context), this.dynamic);
  }

  /** Like `resolveRequest`, but a secret variable gives the mask instead of its value (code snippets hide secrets). */
  public resolveRequestMasked<T>(request: T, context: ScopeContext, mask: string): Resolved<T> {
    return resolveTree(request, this.chainFor(context).maskingSecrets(mask), this.dynamic);
  }

  /** Substitutes the references of one text. */
  public resolveText(text: string, context: ScopeContext): Resolved<string> {
    return resolveText(text, this.chainFor(context), this.dynamic);
  }

  /** The names in the texts that no scope defines, once each, in the order they first appear. */
  public undefinedIn(texts: readonly string[], context: ScopeContext): string[] {
    return [...resolveTree(texts, this.chainFor(context)).report.undefinedNames];
  }

  public list(scope: ScopeRef): Variable[] {
    return this.store.list(scope);
  }

  /** Creates a variable in the scope; the name must be valid and free in that scope. */
  public create(scope: ScopeRef, name: string, value: string, description = ''): Variable {
    if (!isValidVariableName(name)) throw new InvalidVariableError('NAME_INVALID');
    const existing = this.store.list(scope);
    if (existing.some((variable) => variable.name === name)) throw new InvalidVariableError('NAME_TAKEN');
    const created = newVariable(name, value, description);
    this.store.save(scope, [...existing, created]);
    return created;
  }

  /** Replaces the variables of a scope; the table must have valid names that no two rows share. */
  public replace(scope: ScopeRef, variables: readonly Variable[]): Variable[] {
    const problem = problemOf(variables);
    if (problem !== undefined) throw new InvalidVariableError(problem);
    this.store.save(scope, variables);
    return [...variables];
  }

  public persistAll(scope: ScopeRef): Variable[] {
    return this.replace(scope, persistAll(this.store.list(scope)));
  }

  public resetAll(scope: ScopeRef): Variable[] {
    return this.replace(scope, resetAll(this.store.list(scope)));
  }
}
