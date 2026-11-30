import { REFERENCE_PATTERN } from './resolver.js';
import type { Found, ScopeChain, ScopeKind } from './scope.js';

/** How a `{{name}}` stands: it has a value, it is defined without one, or no scope defines it. */
export type VariableState = 'resolved' | 'empty' | 'undefined';

export interface VariableInfo {
  readonly name: string;
  /** The scope the value comes from; a dynamic variable (`{{$guid}}`) has its own kind and no stored value. */
  readonly scope: ScopeKind | 'dynamic' | undefined;
  readonly state: VariableState;
  /** The current value; a secret never leaves this model, so its value is left out. */
  readonly value: string;
  readonly secret: boolean;
}

/** The names a list of texts refers to, once each, in the order they first appear (dynamic names included). */
export function referencesIn(texts: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const text of texts) {
    text.replace(REFERENCE_PATTERN, (reference: string, name: string) => {
      seen.add(name);
      return reference;
    });
  }
  return [...seen];
}

export function describeFound({ variable, scope }: Found): VariableInfo {
  const secret = variable.type === 'secret';
  return {
    name: variable.name,
    scope,
    state: variable.currentValue === '' ? 'empty' : 'resolved',
    value: secret ? '' : variable.currentValue,
    secret,
  };
}

/** What the chain knows about one name; a dynamic name is always resolvable because it is filled in when sent. */
export function describeName(name: string, chain: ScopeChain): VariableInfo {
  if (name.startsWith('$')) return { name, scope: 'dynamic', state: 'resolved', value: '', secret: false };
  const found = chain.find(name);
  return found === undefined
    ? { name, scope: undefined, state: 'undefined', value: '', secret: false }
    : describeFound(found);
}
