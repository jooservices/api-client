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
