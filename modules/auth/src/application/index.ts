export { AuthService, type ResolvedAuth } from './auth-service.js';
export { authorize, previewHeaders } from './authorize.js';
export type { AuthContext, AuthHeader, AuthStore, AuthStrategy, FieldSpec } from './ports.js';
export { AuthRegistry, MASK, type AuthTypeEntry } from './registry.js';
export { bearerStrategy, checkFields, defaultAuthRegistry } from './strategies.js';
