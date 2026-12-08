import type { DynamicVariableProvider } from './dynamic.js';
import type { ScopeChain } from './scope.js';
import { valueToSend } from './variable.js';

export const MAX_DEPTH = 10;

export interface Report {
  /** Names that no scope defines; they stay in the text as they were written. */
  readonly undefinedNames: readonly string[];
  /** Names whose value refers back to themselves (or nests deeper than the limit); they stay unresolved. */
  readonly cycles: readonly string[];
}

export interface Resolved<T> {
  readonly value: T;
  readonly report: Report;
}

export const REFERENCE_PATTERN = /\{\{\s*([^{}\s]+)\s*\}\}/g;

/** Dynamic variables (`{{$guid}}`) are not scope variables; they are generated when a provider is given. */
const isDynamic = (name: string): boolean => name.startsWith('$');

class Collector {
  public readonly missing = new Set<string>();
  public readonly cyclic = new Set<string>();

  public report(): Report {
    return { undefinedNames: [...this.missing], cycles: [...this.cyclic] };
  }
}

function substitute(
  text: string,
  chain: ScopeChain,
  collector: Collector,
  stack: readonly string[],
  dynamic?: DynamicVariableProvider,
): string {
  return text.replace(REFERENCE_PATTERN, (reference: string, name: string) => {
    if (isDynamic(name)) return dynamic?.resolve(name) ?? reference;
    const found = chain.find(name);
    if (found === undefined) {
      collector.missing.add(name);
      return reference;
    }
    if (stack.includes(name) || stack.length >= MAX_DEPTH) {
      collector.cyclic.add(name);
      return reference;
    }
    return substitute(valueToSend(found.variable), chain, collector, [...stack, name], dynamic);
  });
}

/** Replaces every `{{name}}` of the text; a variable whose value holds references is resolved recursively. */
export function resolveText(text: string, chain: ScopeChain, dynamic?: DynamicVariableProvider): Resolved<string> {
  const collector = new Collector();
  return { value: substitute(text, chain, collector, [], dynamic), report: collector.report() };
}

function walk(value: unknown, chain: ScopeChain, collector: Collector, dynamic?: DynamicVariableProvider): unknown {
  if (typeof value === 'string') return value.includes('{{') ? substitute(value, chain, collector, [], dynamic) : value;
  if (Array.isArray(value)) return (value as unknown[]).map((item) => walk(item, chain, collector, dynamic));
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        walk(item, chain, collector, dynamic),
      ]),
    );
  }
  return value;
}

/** Resolves every string anywhere in a structure of plain data (URL, headers, body, file paths, settings). */
export function resolveTree<T>(tree: T, chain: ScopeChain, dynamic?: DynamicVariableProvider): Resolved<T> {
  const collector = new Collector();
  return { value: walk(tree, chain, collector, dynamic) as T, report: collector.report() };
}
