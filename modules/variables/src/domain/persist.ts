import { isValidVariableName, type Variable } from './variable.js';

/** "Persist all": the current value of every variable becomes its initial value. */
export function persistAll(variables: readonly Variable[]): Variable[] {
  return variables.map((variable) => ({ ...variable, initialValue: variable.currentValue }));
}

/** "Reset all": the initial value of every variable comes back as its current value. */
export function resetAll(variables: readonly Variable[]): Variable[] {
  return variables.map((variable) => ({ ...variable, currentValue: variable.initialValue }));
}

export type VariablesProblem = 'NAME_INVALID' | 'NAME_TAKEN';

/** The first problem of a table of variables: a name that is not valid, or one that two rows have. */
export function problemOf(variables: readonly Variable[]): VariablesProblem | undefined {
  const names = new Set<string>();
  for (const variable of variables) {
    if (!isValidVariableName(variable.name)) return 'NAME_INVALID';
    if (names.has(variable.name)) return 'NAME_TAKEN';
    names.add(variable.name);
  }
  return undefined;
}
