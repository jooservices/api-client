import { levelOf, type BodyPreview, type ConsoleEntry, type Header } from '../domain/index.js';

/** Bodies larger than this are not kept for the console. */
export const PREVIEW_LIMIT_BYTES = 256 * 1024;

/** What the console needs to know of a request that was sent. */
export interface SentRecord {
  readonly method: string;
  readonly url: string;
  readonly headers: readonly Header[];
  readonly body?: Uint8Array | undefined;
}

/** What the console needs to know of how the request ended. */
export interface ResultRecord {
  readonly outcome: ConsoleEntry['outcome'];
  readonly errorMessage?: string | undefined;
  readonly response?:
    | {
        readonly statusCode: number;
        readonly statusMessage: string;
        readonly httpVersion: string;
        readonly headers: readonly Header[];
        readonly sizeBytes: number;
        readonly totalMs: number;
        readonly network?: Omit<NonNullable<ConsoleEntry['network']>, 'httpVersion'> | undefined;
      }
    | undefined;
}

/** The text of a body when it is small and text; otherwise only its size and why it is not shown. */
export function previewOf(bytes: Uint8Array | undefined, sizeBytes = bytes?.length ?? 0): BodyPreview | undefined {
  if (bytes === undefined && sizeBytes === 0) return undefined;
  if (bytes === undefined || sizeBytes > PREVIEW_LIMIT_BYTES) return { text: '', sizeBytes, omitted: 'large' };
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), sizeBytes, omitted: 'none' };
  } catch {
    return { text: '', sizeBytes, omitted: 'binary' };
  }
}

/** The console entry of a finished request. `responseBody` is undefined when it was not read. */
export function entryOf(
  id: string,
  at: Date,
  sent: SentRecord,
  result: ResultRecord,
  responseBody: Uint8Array | undefined,
  warnings: readonly string[] = [],
): ConsoleEntry {
  const response = result.response;
  const level = levelOf(result.outcome, response?.statusCode);
  return {
    id,
    at: at.toISOString(),
    level: level === 'info' && warnings.length > 0 ? 'warn' : level,
    kind: 'network',
    method: sent.method,
    url: sent.url,
    outcome: result.outcome,
    statusCode: response?.statusCode,
    statusMessage: response?.statusMessage,
    totalMs: response?.totalMs,
    errorMessage: result.errorMessage,
    network: { ...response?.network, httpVersion: response?.httpVersion },
    requestHeaders: sent.headers,
    requestBody: previewOf(sent.body),
    responseHeaders: response?.headers ?? [],
    responseBody: response === undefined ? undefined : previewOf(responseBody, response.sizeBytes),
    ...(warnings.length === 0 ? {} : { warnings }),
  };
}
