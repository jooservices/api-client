export {
  DYNAMIC_VARIABLE_CATALOG,
  DynamicVariableRegistry,
  type DynamicVariableDefinition,
  type DynamicVariableEntry,
  type DynamicVariableGroup,
  type DynamicVariableProvider,
} from './dynamic.js';
export { MAX_DEPTH, resolveText, resolveTree, type Report, type Resolved } from './resolver.js';
export { PRECEDENCE, ScopeChain, type Found, type ScopeKind } from './scope.js';
export {
  isValidVariableName,
  newVariable,
  valueToExport,
  valueToSend,
  type Variable,
  type VariableType,
} from './variable.js';
export {
  ENVIRONMENT_COLORS,
  MAX_ENVIRONMENT_NAME,
  copyName,
  isValidEnvironmentName,
  type Environment,
  type EnvironmentColor,
  type Pin,
} from './environment.js';
export { persistAll, problemOf, resetAll, type VariablesProblem } from './persist.js';
export { describeFound, describeName, referencesIn, type VariableInfo, type VariableState } from './describe.js';
export { withCurrentValue } from './edit.js';
export { withoutReference } from './remove.js';
