import { NO_BODY, type Body } from './body.js';
import { assertValidMethod } from './http-method.js';
import { newHttpRequest, withUrl, type HttpRequest } from './http-request.js';

export interface HistoryHeader {
  readonly name: string;
  readonly value: string;
}

/** The request exactly as it was sent: the resolved headers, the body and whether the certificate was verified. */
export interface SentRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: readonly HistoryHeader[];
  readonly body: Body;
  readonly verifyTls: boolean;
}

/** What is kept about a response; its body is stored apart and only when it is small. */
export interface HistoryResponse {
  readonly statusCode: number;
  readonly statusMessage: string;
  readonly httpVersion: string;
  readonly headers: readonly HistoryHeader[];
  readonly sizeBytes: number;
  readonly totalMs: number;
}

export type HistoryOutcome = 'completed' | 'failed' | 'cancelled';

export interface HistoryEntry {
  readonly id: string;
  readonly workspaceId: string;
  readonly sentAt: string;
  readonly protocol: string;
  readonly request: SentRequest;
  readonly outcome: HistoryOutcome;
  readonly response: HistoryResponse | undefined;
  readonly errorMessage: string | undefined;
  /** True when the body of the response was kept with the entry. */
  readonly bodyStored: boolean;
}

export type StatusClass = '1xx' | '2xx' | '3xx' | '4xx' | '5xx' | 'error';

export interface HistoryFilter {
  /** Matches the URL, case-insensitively. */
  readonly text?: string | undefined;
  readonly method?: string | undefined;
  readonly statusClass?: StatusClass | undefined;
  readonly protocol?: string | undefined;
  /** ISO instants; the range includes both ends. */
  readonly from?: string | undefined;
  readonly to?: string | undefined;
}

export interface HistorySettings {
  readonly saveResponses: boolean;
  readonly maxEntries: number;
  readonly maxAgeDays: number;
}

export const DEFAULT_HISTORY_SETTINGS: HistorySettings = { saveResponses: true, maxEntries: 1000, maxAgeDays: 90 };

/** A response body larger than this is not kept with its history entry. */
export const HISTORY_BODY_LIMIT = 1_000_000;

export class InvalidHistorySettingsError extends Error {
  public constructor() {
    super('The history limits must be whole numbers: 1 to 100000 entries and 1 to 3650 days.');
    this.name = 'InvalidHistorySettingsError';
  }
}

export function assertValidSettings(settings: HistorySettings): HistorySettings {
  const whole = (value: number, max: number): boolean => Number.isInteger(value) && value >= 1 && value <= max;
  if (!whole(settings.maxEntries, 100_000) || !whole(settings.maxAgeDays, 3650)) {
    throw new InvalidHistorySettingsError();
  }
  return settings;
}

const DAY_MS = 86_400_000;

/**
 * The entries to delete under the retention settings: those older than the maximum age, and the oldest of the rest
 * beyond the maximum count. `entries` may come in any order.
 */
export function expiredIds(
  entries: readonly { readonly id: string; readonly sentAt: string }[],
  settings: HistorySettings,
  now: Date,
): string[] {
  const cutoff = now.getTime() - settings.maxAgeDays * DAY_MS;
  const newestFirst = [...entries].sort((a, b) => b.sentAt.localeCompare(a.sentAt));
  return newestFirst
    .filter((entry, index) => Date.parse(entry.sentAt) < cutoff || index >= settings.maxEntries)
    .map((entry) => entry.id);
}

const pad = (value: number): string => String(value).padStart(2, '0');

/** "Today", "Yesterday" or the date (YYYY-MM-DD) of a moment, in the local time zone. */
export function dayLabel(sentAt: string, now: Date): string {
  const sent = new Date(sentAt);
  const midnight = (date: Date): number => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((midnight(now) - midnight(sent)) / DAY_MS);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${String(sent.getFullYear())}-${pad(sent.getMonth() + 1)}-${pad(sent.getDate())}`;
}

export interface DayGroup<T> {
  readonly label: string;
  readonly entries: readonly T[];
}

/** Groups entries (newest first) by day, keeping their order. */
export function groupByDay<T extends { readonly sentAt: string }>(entries: readonly T[], now: Date): DayGroup<T>[] {
  const groups: { label: string; entries: T[] }[] = [];
  for (const entry of entries) {
    const label = dayLabel(entry.sentAt, now);
    const last = groups.at(-1);
    if (last?.label === label) last.entries.push(entry);
    else groups.push({ label, entries: [entry] });
  }
  return groups;
}

/** The request of a history entry as a new draft: what was sent, ready to be edited and sent again. */
export function requestFromSent(sent: SentRequest): HttpRequest {
  const base = withUrl(newHttpRequest(), sent.url);
  return {
    ...base,
    method: assertValidMethod(sent.method),
    verifyTls: sent.verifyTls,
    headers: sent.headers.map((header) => ({ enabled: true, key: header.name, value: header.value, description: '' })),
    body: sent.body,
  };
}

export interface DiffRow {
  readonly field: string;
  readonly left: string;
  readonly right: string;
  readonly same: boolean;
}

const row = (field: string, left: string, right: string): DiffRow => ({ field, left, right, same: left === right });

function headerRows(prefix: string, a: readonly HistoryHeader[], b: readonly HistoryHeader[]): DiffRow[] {
  const valueOf = (headers: readonly HistoryHeader[], name: string): string =>
    headers
      .filter((header) => header.name.toLowerCase() === name)
      .map((header) => header.value)
      .join(', ');
  const names = [...new Set([...a, ...b].map((header) => header.name.toLowerCase()))].sort();
  return names.map((name) => row(`${prefix} ${name}`, valueOf(a, name), valueOf(b, name)));
}

/** The differences between two requests as sent, field by field (headers by name). */
export function diffRequests(a: SentRequest, b: SentRequest): DiffRow[] {
  const bodyText = (body: Body): string => (body === NO_BODY ? '' : JSON.stringify(body));
  return [
    row('Method', a.method, b.method),
    row('URL', a.url, b.url),
    ...headerRows('Header', a.headers, b.headers),
    row('Body', bodyText(a.body), bodyText(b.body)),
    row('Verify certificate', String(a.verifyTls), String(b.verifyTls)),
  ];
}

const summary = (response: HistoryResponse | undefined): readonly [string, string, string, string] =>
  response === undefined
    ? ['', '', '', '']
    : [
        `${String(response.statusCode)} ${response.statusMessage}`,
        response.httpVersion,
        `${String(response.totalMs)} ms`,
        `${String(response.sizeBytes)} bytes`,
      ];

/** The differences between two responses: status, version, time, size and headers by name. */
export function diffResponses(a: HistoryResponse | undefined, b: HistoryResponse | undefined): DiffRow[] {
  const [statusA, versionA, timeA, sizeA] = summary(a);
  const [statusB, versionB, timeB, sizeB] = summary(b);
  return [
    row('Status', statusA, statusB),
    row('HTTP version', versionA, versionB),
    row('Time', timeA, timeB),
    row('Size', sizeA, sizeB),
    ...headerRows('Response header', a?.headers ?? [], b?.headers ?? []),
  ];
}

export interface LineDiff {
  readonly kind: 'same' | 'removed' | 'added';
  readonly text: string;
}

/** Compare line by line only up to this many lines on each side. */
export const LINE_DIFF_LIMIT = 2000;

/** The lengths of the longest common tails of `left[i..]` and `right[j..]`, for every i and j. */
class CommonTails {
  private readonly cells: Uint32Array;
  private readonly width: number;

  public constructor(left: readonly string[], right: readonly string[]) {
    this.width = right.length + 1;
    this.cells = new Uint32Array((left.length + 1) * this.width);
    for (let i = left.length - 1; i >= 0; i--) {
      for (let j = right.length - 1; j >= 0; j--) {
        const length =
          left[i] === right[j] ? this.at(i + 1, j + 1) + 1 : Math.max(this.at(i + 1, j), this.at(i, j + 1));
        this.cells.set([length], i * this.width + j);
      }
    }
  }

  public at(i: number, j: number): number {
    return Number(this.cells[i * this.width + j]);
  }
}

type Step = LineDiff['kind'];

/** What the line diff does at positions i and j: keep a common line, drop a left line or add a right line. */
function stepAt(table: CommonTails, left: readonly string[], right: readonly string[], i: number, j: number): Step {
  if (i < left.length && j < right.length && left[i] === right[j]) return 'same';
  const dropLeft = j >= right.length || (i < left.length && table.at(i + 1, j) >= table.at(i, j + 1));
  return dropLeft ? 'removed' : 'added';
}

/** A line diff of two texts; undefined when either has more than `LINE_DIFF_LIMIT` lines. */
export function diffLines(a: string, b: string): LineDiff[] | undefined {
  const left = a === '' ? [] : a.split('\n');
  const right = b === '' ? [] : b.split('\n');
  if (left.length > LINE_DIFF_LIMIT || right.length > LINE_DIFF_LIMIT) return undefined;
  const table = new CommonTails(left, right);
  const result: LineDiff[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    const kind = stepAt(table, left, right, i, j);
    result.push({ kind, text: String(kind === 'added' ? right[j] : left[i]) });
    if (kind !== 'added') i++;
    if (kind !== 'removed') j++;
  }
  return result;
}
