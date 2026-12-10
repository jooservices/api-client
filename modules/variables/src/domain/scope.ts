import type { Variable } from './variable.js';

export type ScopeKind = 'local' | 'data' | 'environment' | 'collection' | 'global';

/** From the strongest to the weakest: Local > Data > Environment > Collection > Global. */
export const PRECEDENCE: readonly ScopeKind[] = ['local', 'data', 'environment', 'collection', 'global'];

export interface Found {
  readonly variable: Variable;
  readonly scope: ScopeKind;
}

/** The enabled variables of a scope by name; when a name is repeated the first one wins. */
function index(variables: readonly Variable[]): Map<string, Variable> {
  const byName = new Map<string, Variable>();
  for (const variable of variables) {
    if (variable.enabled && !byName.has(variable.name)) byName.set(variable.name, variable);
  }
  return byName;
}

/** The variables of every scope that applies to one request, searched in the order of precedence. */
export class ScopeChain {
  private readonly indexed: readonly (readonly [ScopeKind, Map<string, Variable>])[];

  public constructor(scopes: Readonly<Partial<Record<ScopeKind, readonly Variable[]>>>) {
    this.indexed = PRECEDENCE.map((scope) => [scope, index(scopes[scope] ?? [])] as const);
  }

  /** The same scopes with the value of every secret variable replaced by the mask, for text that may be shared. */
  public maskingSecrets(mask: string): ScopeChain {
    const scopes = Object.fromEntries(
      this.indexed.map(([scope, byName]) => [
        scope,
        [...byName.values()].map((variable) =>
          variable.type === 'secret' ? { ...variable, currentValue: mask } : variable,
        ),
      ]),
    );
    return new ScopeChain(scopes);
  }

  /** The first enabled variable with the name; disabled variables are ignored. */
  public find(name: string): Found | undefined {
    for (const [scope, byName] of this.indexed) {
      const variable = byName.get(name);
      if (variable !== undefined) return { variable, scope };
    }
    return undefined;
  }

  /** Every name that has a value in some scope, with the scope that wins, strongest scope first. */
  public effective(): Found[] {
    const seen = new Set<string>();
    const winners: Found[] = [];
    for (const [scope, byName] of this.indexed) {
      for (const [name, variable] of byName) {
        if (seen.has(name)) continue;
        seen.add(name);
        winners.push({ variable, scope });
      }
    }
    return winners;
  }
}
