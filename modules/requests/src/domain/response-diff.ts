import {
  diffLines,
  diffResponses,
  type DiffRow,
  type HistoryHeader,
  type HistoryResponse,
  type LineDiff,
} from './history.js';

/** Headers that change on every response without the API having changed (F-RES-07, FR-RES-07-3). */
export const VOLATILE_HEADERS: ReadonlySet<string> = new Set([
  'date',
  'etag',
  'last-modified',
  'expires',
  'age',
  'server-timing',
  'x-request-id',
  'x-correlation-id',
  'x-trace-id',
  'x-amzn-trace-id',
  'x-runtime',
  'cf-ray',
]);

export const isVolatileHeader = (name: string): boolean => VOLATILE_HEADERS.has(name.toLowerCase());

const withoutVolatile = (headers: readonly HistoryHeader[]): HistoryHeader[] =>
  headers.filter((header) => !isVolatileHeader(header.name));

function sortedKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortedKeys);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, inner]) => [key, sortedKeys(inner)]),
  );
}

/**
 * The text to compare for a body: JSON is parsed and printed with two spaces and sorted keys, so that a different key
 * order or a different formatting is not a difference and arrays keep their order; any other text is kept as it is.
 */
export function normaliseBody(text: string): string {
  try {
    return JSON.stringify(sortedKeys(JSON.parse(text)), null, 2);
  } catch {
    return text;
  }
}

export interface ResponseDiffSummary {
  /** Counts of the lines of the body; undefined when the bodies are too long to compare line by line. */
  readonly removedLines: number | undefined;
  readonly addedLines: number | undefined;
  readonly previousStatus: string;
  readonly currentStatus: string;
  readonly statusChanged: boolean;
  readonly previousMs: number;
  readonly currentMs: number;
  /** Current time minus previous time, in milliseconds. */
  readonly deltaMs: number;
}

export interface ResponseDiff {
  /** Status, version, time, size and (unless volatile ones are ignored) the headers of the two responses. */
  readonly response: DiffRow[];
  readonly body: LineDiff[] | undefined;
  readonly summary: ResponseDiffSummary;
}

export interface ResponseDiffOptions {
  /** Include Date, ETag and the other volatile headers; they are ignored by default. */
  readonly includeVolatile?: boolean;
}

const statusOf = (response: HistoryResponse): string => `${String(response.statusCode)} ${response.statusMessage}`;

const countOf = (lines: readonly LineDiff[] | undefined, kind: LineDiff['kind']): number | undefined =>
  lines?.filter((line) => line.kind === kind).length;

/** The difference between the previous and the current response of a request, with its summary. */
export function diffPrevious(
  previous: { readonly response: HistoryResponse; readonly body: string },
  current: { readonly response: HistoryResponse; readonly body: string },
  options: ResponseDiffOptions = {},
): ResponseDiff {
  const prepare = (response: HistoryResponse): HistoryResponse =>
    options.includeVolatile === true ? response : { ...response, headers: withoutVolatile(response.headers) };
  const body = diffLines(normaliseBody(previous.body), normaliseBody(current.body));
  return {
    response: diffResponses(prepare(previous.response), prepare(current.response)),
    body,
    summary: {
      removedLines: countOf(body, 'removed'),
      addedLines: countOf(body, 'added'),
      previousStatus: statusOf(previous.response),
      currentStatus: statusOf(current.response),
      statusChanged: statusOf(previous.response) !== statusOf(current.response),
      previousMs: previous.response.totalMs,
      currentMs: current.response.totalMs,
      deltaMs: current.response.totalMs - previous.response.totalMs,
    },
  };
}
