import {
  bodyHeaderInfo,
  httpSendOptions,
  resolveHeaders,
  settingsOf,
  urlToSend,
  type HttpRequest,
} from '@api-client/requests';
import type { SendInputMessage } from '../../../shared/execution-channels.js';

/** Where a request is sent from: the workspace, the saved request and the environment the selector shows. */
export interface SendOrigin {
  readonly requestId: string;
  readonly workspaceId?: string | undefined;
  readonly elementId?: string | undefined;
  readonly environmentId?: string | undefined;
}

/**
 * The authorization a send carries from the window: "No Auth" when the person switched the generated Authorization
 * header off, the draft of a request that is not saved, and nothing for a saved request, whose stored authorization
 * (and the one of its parents) the main process reads.
 */
function authOf(
  request: HttpRequest,
  elementId: string | undefined,
): { readonly auth?: { readonly type: string; readonly fields: Readonly<Record<string, string>> } } {
  if (request.disabledGenerated.includes('authorization')) return { auth: { type: 'none', fields: {} } };
  return elementId === undefined && request.auth !== undefined ? { auth: request.auth } : {};
}

/**
 * What the window sends to the main process for a request: a send, and the Code panel, read it the same way. A send
 * carries every header that is sent; with `writtenHeadersOnly` (the Code panel) only the headers the person wrote do,
 * because the headers the client makes by itself (User-Agent, Host, the client token) are not part of the request.
 */
export function sendMessageOf(request: HttpRequest, origin: SendOrigin, writtenHeadersOnly = false): SendInputMessage {
  const url = urlToSend(request);
  const settings = settingsOf(request);
  const { entries } = resolveHeaders(request, {
    url,
    token: globalThis.crypto.randomUUID(),
    body: bodyHeaderInfo(request.body),
  });
  const sentEntries = entries.filter((entry) => entry.status === 'sent');
  // The main process makes the Content-Type (with the multipart boundary) and the Content-Length of the body.
  const generated = (name: string): boolean =>
    sentEntries.some((entry) => entry.origin === 'body' && entry.name === name);
  return {
    requestId: origin.requestId,
    method: request.method,
    url,
    headers: sentEntries
      .filter((entry) => (writtenHeadersOnly ? entry.origin === 'user' : entry.origin !== 'body'))
      .map(({ name, value }) => ({ name, value })),
    body: request.body,
    generated: { contentType: generated('Content-Type'), contentLength: generated('Content-Length') },
    verifyTls: request.verifyTls,
    http: httpSendOptions(settings),
    ...(settings.timeoutMs > 0 ? { timeoutMs: settings.timeoutMs } : {}),
    ...(origin.workspaceId === undefined ? {} : { workspaceId: origin.workspaceId }),
    ...(origin.elementId === undefined ? {} : { elementId: origin.elementId }),
    ...(origin.environmentId === undefined ? {} : { environmentId: origin.environmentId }),
    ...authOf(request, origin.elementId),
  };
}
