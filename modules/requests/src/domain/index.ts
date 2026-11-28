export { ALLOWED, decodeSelection, encodeComponent, encodeSelection } from './encoding.js';
export {
  InvalidMethodError,
  STANDARD_METHODS,
  assertValidMethod,
  isStandardMethod,
  isValidMethod,
} from './http-method.js';
export {
  ProtocolLockedError,
  effectiveUrl,
  markSaved,
  newHttpRequest,
  urlToSend,
  withEncoding,
  withMethod,
  withName,
  withParams,
  withPathVariables,
  withProtocol,
  withUrl,
  type HttpRequest,
  type ProtocolType,
} from './http-request.js';
export { NEW_ITEMS, type NewItem } from './new-items.js';
export {
  fromBulkText,
  mergeQuery,
  pathVariableNames,
  replaceQuery,
  syncPathVariables,
  toBulkText,
  type Param,
  type PathVariable,
} from './params.js';
export { encodeUrl, ensureScheme, parseUrl, serializeUrl, type UrlParts } from './url.js';
