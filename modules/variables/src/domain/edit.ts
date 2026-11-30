import type { Variable } from './variable.js';

/**
 * The variables with the current value of one changed; the initial value (the one that is exported and shared) is
 * left alone. Undefined when no enabled variable has the name.
 */
export function withCurrentValue(variables: readonly Variable[], name: string, value: string): Variable[] | undefined {
  const target = variables.findIndex((variable) => variable.name === name && variable.enabled);
  if (target < 0) return undefined;
  return variables.map((variable, index) => (index === target ? { ...variable, currentValue: value } : variable));
}
