import type { HttpRequest } from './http-request.js';

/** A response as the window knows it when a request is saved. */
export interface ResponseSnapshot {
  readonly statusCode: number;
  readonly statusMessage: string;
  readonly headers: readonly { readonly name: string; readonly value: string }[];
  readonly totalMs: number;
  readonly body: Uint8Array;
}

/** What is stored with a request: the response without raw bytes, the body limited and encoded as Base64. */
export interface StoredResponse {
  readonly statusCode: number;
  readonly statusMessage: string;
  readonly headers: readonly { readonly name: string; readonly value: string }[];
  readonly totalMs: number;
  readonly bodyBase64: string;
  /** True when the body was cut at the limit. */
  readonly truncated: boolean;
}

/** A stored response body is cut at 1 MiB: the request must stay light to open, sync and export. */
export const MAX_STORED_BODY_BYTES = 1024 * 1024;

const CHUNK = 0x8000;

/** Base64 without Node's Buffer, so the window can use it too. */
function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + CHUNK));
  }
  return btoa(binary);
}

/**
 * The response to store with the request: nothing unless the request asks for it ("persist last response with the
 * request"), and nothing when there is no response.
 */
export function lastResponseToStore(
  request: HttpRequest,
  response: ResponseSnapshot | undefined,
): StoredResponse | undefined {
  if (!request.persistLastResponse || response === undefined) return undefined;
  const truncated = response.body.length > MAX_STORED_BODY_BYTES;
  const kept = truncated ? response.body.subarray(0, MAX_STORED_BODY_BYTES) : response.body;
  return {
    statusCode: response.statusCode,
    statusMessage: response.statusMessage,
    headers: response.headers.map(({ name, value }) => ({ name, value })),
    totalMs: response.totalMs,
    bodyBase64: toBase64(kept),
    truncated,
  };
}
