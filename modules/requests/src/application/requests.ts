import {
  newHttpRequest,
  resetSetting,
  withSetting,
  withBody,
  withAuth,
  withEncoding,
  withVerifyTls,
  withGeneratedHeader,
  withHeaders,
  withMethod,
  withName,
  withParams,
  withPersistLastResponse,
  withPathVariables,
  withProtocol,
  withUrl,
  type AuthDraft,
  type Body,
  type HttpRequest,
  type Param,
  type PathVariable,
  type ProtocolType,
  type SettingName,
  type SettingValues,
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
  | { readonly kind: 'auth'; readonly auth: AuthDraft }
  | { readonly kind: 'method'; readonly method: string }
  | { readonly kind: 'name'; readonly name: string }
  | { readonly kind: 'encoding'; readonly encodeUrlAutomatically: boolean }
  | { readonly kind: 'verifyTls'; readonly verifyTls: boolean }
  | { readonly kind: 'persistLastResponse'; readonly persistLastResponse: boolean }
  | SettingChange
  | { readonly kind: 'resetSetting'; readonly name: SettingName };

/** One edit of the Settings tab: the name decides the type of the value. */
export type SettingChange = {
  [N in SettingName]: { readonly kind: 'setting'; readonly name: N; readonly value: SettingValues[N] };
}[SettingName];

/** An edit of one setting; the name and the value are checked against each other by the types of the caller. */
export function settingChange<N extends SettingName>(name: N, value: SettingValues[N]): SettingChange {
  return { kind: 'setting', name, value } as SettingChange;
}

type ContentChange = Extract<
  DraftChange,
  { kind: 'url' | 'params' | 'pathVariables' | 'headers' | 'generatedHeader' | 'body' | 'auth' }
>;

/** The edits of what the request sends: address, parameters, headers and body. */
function updateContent(request: HttpRequest, change: ContentChange): HttpRequest {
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
    case 'auth':
      return withAuth(request, change.auth);
  }
}

type SettingsChange = Exclude<DraftChange, ContentChange>;

const CONTENT_KINDS: ReadonlySet<string> = new Set([
  'url',
  'params',
  'pathVariables',
  'headers',
  'generatedHeader',
  'body',
  'auth',
]);

const isContent = (change: DraftChange): change is ContentChange => CONTENT_KINDS.has(change.kind);

/** The edits of the settings of the request: name, method, encoding and certificate verification. */
function updateSettings(request: HttpRequest, change: SettingsChange): HttpRequest {
  switch (change.kind) {
    case 'method':
      return withMethod(request, change.method);
    case 'name':
      return withName(request, change.name);
    case 'encoding':
      return withEncoding(request, change.encodeUrlAutomatically);
    case 'verifyTls':
      return withVerifyTls(request, change.verifyTls);
    case 'persistLastResponse':
      return withPersistLastResponse(request, change.persistLastResponse);
    case 'setting':
      return withSetting(request, change.name, change.value);
    case 'resetSetting':
      return resetSetting(request, change.name);
  }
}

/** Update request draft: one entry point for every edit of the request builder. */
export function updateRequestDraft(request: HttpRequest, change: DraftChange): HttpRequest {
  return isContent(change) ? updateContent(request, change) : updateSettings(request, change);
}

/** Switch request type: refused after the first save. */
export function switchRequestType(request: HttpRequest, protocol: ProtocolType): HttpRequest {
  return withProtocol(request, protocol);
}
