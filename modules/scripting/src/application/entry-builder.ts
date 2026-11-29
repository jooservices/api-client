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

type Response = NonNullable<ResultRecord['response']>;

/** The part of an entry that comes from the response (everything is empty for a request without one). */
function responsePart(
  response: ResultRecord['response'],
  body: Uint8Array | undefined,
): Pick<ConsoleEntry, 'statusCode' | 'statusMessage' | 'totalMs' | 'network' | 'responseHeaders' | 'responseBody'> {
  const found: Response | undefined = response;
  return {
    statusCode: found?.statusCode,
    statusMessage: found?.statusMessage,
    totalMs: found?.totalMs,
    network: { ...found?.network, httpVersion: found?.httpVersion },
    responseHeaders: found?.headers ?? [],
    responseBody: found === undefined ? undefined : previewOf(body, found.sizeBytes),
  };
}

/** Warnings make an otherwise fine request a warning; failures and errors stay what they are. */
function levelWith(level: ConsoleEntry['level'], warnings: readonly string[]): ConsoleEntry['level'] {
  return level === 'info' && warnings.length > 0 ? 'warn' : level;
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
  return {
    id,
    at: at.toISOString(),
    level: levelWith(levelOf(result.outcome, result.response?.statusCode), warnings),
    kind: 'network',
    method: sent.method,
    url: sent.url,
    outcome: result.outcome,
    errorMessage: result.errorMessage,
    requestHeaders: sent.headers,
    requestBody: previewOf(sent.body),
    ...responsePart(result.response, responseBody),
    ...(warnings.length === 0 ? {} : { warnings }),
  };
}
