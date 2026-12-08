import { newHttpRequest, type HttpRequest } from './http-request.js';

/** The version of the saved form; a later version reads older ones. */
export const SAVED_REQUEST_VERSION = 1;

/** The text a saved request is stored as: a versioned document, so that the form can change later. */
export function serializeRequest(request: HttpRequest): string {
  // The authorization has its own encrypted store; its secrets never become part of the request text.
  const content = Object.fromEntries(Object.entries(request).filter(([name]) => name !== 'auth'));
  return JSON.stringify({ version: SAVED_REQUEST_VERSION, request: { ...content, saved: true } });
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/**
 * The request in a stored text, or nothing when the text is not a saved request. Fields that an older version did not
 * know take their defaults, so an older saved request still opens.
 */
export function parseSavedRequest(text: string): HttpRequest | undefined {
  try {
    const document: unknown = JSON.parse(text);
    if (!isRecord(document) || document['version'] !== SAVED_REQUEST_VERSION || !isRecord(document['request'])) {
      return undefined;
    }
    const stored = document['request'];
    if (typeof stored['method'] !== 'string' || typeof stored['url'] !== 'string') return undefined;
    return { ...newHttpRequest(), ...(stored as Partial<HttpRequest>), saved: true };
  } catch {
    return undefined;
  }
}
