import { NO_BODY, type Body } from './body.js';
import { assertValidMethod } from './http-method.js';
import { mergeQuery, replaceQuery, syncPathVariables, type Param, type PathVariable } from './params.js';
import { encodeUrl, parseUrl, serializeUrl } from './url.js';

export type ProtocolType = 'http' | 'graphql' | 'grpc' | 'websocket' | 'socketio' | 'mqtt' | 'kafka' | 'mcp' | 'data';

export class ProtocolLockedError extends Error {
  public constructor() {
    super('The protocol of a saved request cannot be changed.');
    this.name = 'ProtocolLockedError';
  }
}

export interface HttpRequest {
  readonly protocol: ProtocolType;
  readonly name: string;
  readonly method: string;
  readonly url: string;
  readonly params: readonly Param[];
  readonly pathVariables: readonly PathVariable[];
  readonly encodeUrlAutomatically: boolean;
  /** False turns off certificate verification for this request only (a visible setting of the request). */
  readonly verifyTls: boolean;
  /** True stores the last response with the request when it is saved (off by default). */
  readonly persistLastResponse: boolean;
  /** The headers the user wrote (the Headers tab). */
  readonly headers: readonly Param[];
  /** Lower-case names of generated headers the user switched off. */
  readonly disabledGenerated: readonly string[];
  /** The Body tab: none by default. */
  readonly body: Body;
  /** After the first save the protocol is fixed. */
  readonly saved: boolean;
}

/** A new unsaved request: "Untitled Request", GET and an empty URL. */
export function newHttpRequest(): HttpRequest {
  return {
    protocol: 'http',
    name: 'Untitled Request',
    method: 'GET',
    url: '',
    params: [],
    pathVariables: [],
    encodeUrlAutomatically: true,
    verifyTls: true,
    persistLastResponse: false,
    headers: [],
    disabledGenerated: [],
    body: NO_BODY,
    saved: false,
  };
}

/** The user edited the URL: the table follows the query string and the path variables follow the path. */
export function withUrl(request: HttpRequest, url: string): HttpRequest {
  return {
    ...request,
    url,
    params: mergeQuery(request.params, parseUrl(url).query),
    pathVariables: syncPathVariables(request.pathVariables, url),
  };
}

/** The user edited the Params table: the URL follows the enabled rows. */
export function withParams(request: HttpRequest, params: readonly Param[]): HttpRequest {
  return { ...request, params, url: replaceQuery(request.url, params) };
}

export function withMethod(request: HttpRequest, method: string): HttpRequest {
  return { ...request, method: assertValidMethod(method) };
}

export function withHeaders(request: HttpRequest, headers: readonly Param[]): HttpRequest {
  return { ...request, headers };
}

/** Switches a generated header off or on again; names compare case-insensitively. */
export function withGeneratedHeader(request: HttpRequest, name: string, disabled: boolean): HttpRequest {
  const key = name.trim().toLowerCase();
  const others = request.disabledGenerated.filter((candidate) => candidate !== key);
  return { ...request, disabledGenerated: disabled ? [...others, key] : others };
}

export function withBody(request: HttpRequest, body: Body): HttpRequest {
  return { ...request, body };
}

export function withPathVariables(request: HttpRequest, pathVariables: readonly PathVariable[]): HttpRequest {
  return { ...request, pathVariables };
}

export function withName(request: HttpRequest, name: string): HttpRequest {
  return { ...request, name };
}

export function withEncoding(request: HttpRequest, encodeUrlAutomatically: boolean): HttpRequest {
  return { ...request, encodeUrlAutomatically };
}

export function withVerifyTls(request: HttpRequest, verifyTls: boolean): HttpRequest {
  return { ...request, verifyTls };
}

export function withPersistLastResponse(request: HttpRequest, persistLastResponse: boolean): HttpRequest {
  return { ...request, persistLastResponse };
}

/** Switch request type: only before the first save. */
export function withProtocol(request: HttpRequest, protocol: ProtocolType): HttpRequest {
  if (request.saved) throw new ProtocolLockedError();
  return { ...request, protocol };
}

export function markSaved(request: HttpRequest): HttpRequest {
  return { ...request, saved: true };
}

/** The URL that is sent: encoded per component when "Encode URL automatically" is on. */
export function effectiveUrl(request: HttpRequest): string {
  return request.encodeUrlAutomatically ? encodeUrl(request.url) : request.url;
}

/** The URL of a Send: `:name` path segments are replaced by the path variable values, then the URL is encoded. */
export function urlToSend(request: HttpRequest): string {
  const parts = parseUrl(request.url);
  const path = parts.path
    .split('/')
    .map((segment) => {
      const variable = request.pathVariables.find((candidate) => segment === `:${candidate.key}`);
      return variable === undefined || variable.value === '' ? segment : variable.value;
    })
    .join('/');
  return effectiveUrl({ ...request, url: serializeUrl({ ...parts, path }) });
}
