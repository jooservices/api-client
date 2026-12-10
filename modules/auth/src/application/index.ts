export { AuthService, type ResolvedAuth } from './auth-service.js';
export { authorize, authorizeQuery, previewHeaders } from './authorize.js';
export type { AuthContext, AuthHeader, AuthQuery, AuthStore, AuthStrategy, FieldSpec } from './ports.js';
export { AuthRegistry, MASK, type AuthTypeEntry } from './registry.js';
export { apiKeyStrategy, basicStrategy, bearerStrategy, checkFields, defaultAuthRegistry } from './strategies.js';
