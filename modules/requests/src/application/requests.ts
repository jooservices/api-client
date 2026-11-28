import {
  newHttpRequest,
  withBody,
  withEncoding,
  withGeneratedHeader,
  withHeaders,
  withMethod,
  withName,
  withParams,
  withPathVariables,
  withProtocol,
  withUrl,
  type Body,
  type HttpRequest,
  type Param,
  type PathVariable,
  type ProtocolType,
} from '../domain/index.js';

export class NotAvailableError extends Error {
  public constructor(public readonly typeId: string) {
    super(`"${typeId}" cannot be created yet.`);
    this.name = 'NotAvailableError';
  }
}

/** Create request: only HTTP exists in this phase; the other types of the New dialog arrive with their phases. */
export function createRequest(typeId: string): HttpRequest {
  if (typeId !== 'http') throw new NotAvailableError(typeId);
  return newHttpRequest();
}

export type DraftChange =
  | { readonly kind: 'url'; readonly url: string }
  | { readonly kind: 'params'; readonly params: readonly Param[] }
  | { readonly kind: 'pathVariables'; readonly pathVariables: readonly PathVariable[] }
  | { readonly kind: 'headers'; readonly headers: readonly Param[] }
  | { readonly kind: 'generatedHeader'; readonly name: string; readonly disabled: boolean }
  | { readonly kind: 'body'; readonly body: Body }
  | { readonly kind: 'method'; readonly method: string }
  | { readonly kind: 'name'; readonly name: string }
  | { readonly kind: 'encoding'; readonly encodeUrlAutomatically: boolean };

/** Update request draft: one entry point for every edit of the request builder. */
export function updateRequestDraft(request: HttpRequest, change: DraftChange): HttpRequest {
  switch (change.kind) {
    case 'url':
      return withUrl(request, change.url);
    case 'params':
      return withParams(request, change.params);
    case 'pathVariables':
      return withPathVariables(request, change.pathVariables);
    case 'headers':
      return withHeaders(request, change.headers);
    case 'generatedHeader':
      return withGeneratedHeader(request, change.name, change.disabled);
    case 'body':
      return withBody(request, change.body);
    case 'method':
      return withMethod(request, change.method);
    case 'name':
      return withName(request, change.name);
    case 'encoding':
      return withEncoding(request, change.encodeUrlAutomatically);
  }
}

/** Switch request type: refused after the first save. */
export function switchRequestType(request: HttpRequest, protocol: ProtocolType): HttpRequest {
  return withProtocol(request, protocol);
}
