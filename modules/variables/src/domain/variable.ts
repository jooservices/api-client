export type VariableType = 'default' | 'secret';

export interface Variable {
  readonly name: string;
  /** The value that is exported and shared. */
  readonly initialValue: string;
  /** The value that is used when a request is sent. */
  readonly currentValue: string;
  readonly enabled: boolean;
  readonly description: string;
  readonly type: VariableType;
}

/** A variable name has no braces or white space, so `{{name}}` cannot be mistaken for something else. */
const NAME = /^[^\s{}]+$/;

export function isValidVariableName(name: string): boolean {
  return NAME.test(name);
}

/** A new variable: the initial and the current value start equal. */
export function newVariable(name: string, value: string, description = ''): Variable {
  return { name, initialValue: value, currentValue: value, enabled: true, description, type: 'default' };
}

/** What sending uses. */
export function valueToSend(variable: Variable): string {
  return variable.currentValue;
}

/** What an export and a share carry: the initial value, never the current one. */
export function valueToExport(variable: Variable): string {
  return variable.initialValue;
}
