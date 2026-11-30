import { definitionOf, type SettingDefinition, type SettingKind, type SettingValue } from './definitions.js';
import { SHORTCUT_PREFIX, isBindingValue } from './shortcuts.js';

export type SettingProblem = 'UNKNOWN_SETTING' | 'WRONG_TYPE' | 'NOT_ALLOWED' | 'OUT_OF_RANGE' | 'TOO_LONG';

export class InvalidSettingError extends Error {
  public constructor(
    public readonly problem: SettingProblem,
    public readonly key: string,
  ) {
    super(`The setting "${key}" was refused: ${problem}.`);
    this.name = 'InvalidSettingError';
  }
}

type Checker = (kind: never, value: unknown) => SettingProblem | undefined;

const CHECKERS: {
  readonly [K in SettingKind['kind']]: (
    kind: Extract<SettingKind, { kind: K }>,
    value: unknown,
  ) => SettingProblem | undefined;
} = {
  boolean: (_kind, value) => (typeof value === 'boolean' ? undefined : 'WRONG_TYPE'),
  choice: (kind, value) => {
    if (typeof value !== 'string') return 'WRONG_TYPE';
    return kind.options.includes(value) ? undefined : 'NOT_ALLOWED';
  },
  integer: (kind, value) => {
    if (typeof value !== 'number' || !Number.isInteger(value)) return 'WRONG_TYPE';
    return value >= kind.min && value <= kind.max ? undefined : 'OUT_OF_RANGE';
  },
  text: (kind, value) => {
    if (typeof value !== 'string') return 'WRONG_TYPE';
    return value.length <= kind.maxLength ? undefined : 'TOO_LONG';
  },
};

/** The problem with a value for the definition, or undefined when the value is valid. */
export function problemWith(definition: SettingDefinition, value: unknown): SettingProblem | undefined {
  const check = CHECKERS[definition.kind.kind] as Checker;
  const problem = check(definition.kind as never, value);
  if (problem !== undefined) return problem;
  const isShortcut = definition.key.startsWith(SHORTCUT_PREFIX);
  return isShortcut && !isBindingValue(value as string) ? 'NOT_ALLOWED' : undefined;
}

/** The value for a key, or the reason it is refused. */
export function validateSetting(key: string, value: unknown): SettingValue {
  const definition = definitionOf(key);
  if (definition === undefined) throw new InvalidSettingError('UNKNOWN_SETTING', key);
  const problem = problemWith(definition, value);
  if (problem !== undefined) throw new InvalidSettingError(problem, key);
  return value as SettingValue;
}
