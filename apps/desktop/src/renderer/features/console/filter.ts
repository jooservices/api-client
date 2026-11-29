import type { ConsoleView } from './api.js';

export type LevelFilter = 'all' | 'info' | 'warn' | 'error';
export type TypeFilter = 'all' | 'network' | 'log';

export interface ConsoleFilter {
  readonly level: LevelFilter;
  readonly type: TypeFilter;
  readonly text: string;
  readonly hideNetwork: boolean;
}

export const NO_FILTER: ConsoleFilter = { level: 'all', type: 'all', text: '', hideNetwork: false };

type Body = NonNullable<ConsoleView['entry']['responseBody']>;

/** The text of a body, or a note saying why it is not shown. */
export function bodyText(body: Body | undefined): string {
  if (body === undefined) return '';
  return body.omitted === 'none' ? body.text : `[${body.omitted} body, ${String(body.sizeBytes)} bytes]`;
}

/** The status of an entry as one short phrase for the list: `201 Created`, `failed` or `cancelled`. */
export function statusOf(view: ConsoleView): string {
  const { entry } = view;
  if (entry.statusCode !== undefined) return `${String(entry.statusCode)} ${entry.statusMessage ?? ''}`.trim();
  return entry.outcome;
}

/** The time of an entry for the list: hours, minutes, seconds and milliseconds (UTC). */
export function timeOf(at: string): string {
  return at.slice(11, 23);
}

/** The whole entry as text: what the search looks in and what Copy puts on the clipboard. */
export function viewText(view: ConsoleView): string {
  const { entry } = view;
  const timing = entry.totalMs === undefined ? '' : ` ${String(entry.totalMs)} ms`;
  const lines = [
    `${entry.at} ${entry.level.toUpperCase()} ${entry.method} ${entry.url} ${statusOf(view)}${timing}`,
    ...(entry.errorMessage === undefined ? [] : [`Error: ${entry.errorMessage}`]),
    ...(entry.warnings ?? []).map((warning) => `Warning: ${warning}`),
    '',
    view.rawRequest,
    '',
    ...entry.responseHeaders.map((header) => `${header.name}: ${header.value}`),
    '',
    bodyText(entry.responseBody),
  ];
  return lines.join('\n');
}

/** The entries that pass the filters. */
export function filterViews(views: readonly ConsoleView[], filter: ConsoleFilter): ConsoleView[] {
  const needle = filter.text.trim().toLowerCase();
  return views.filter((view) => {
    const { entry } = view;
    if (filter.hideNetwork && entry.kind === 'network') return false;
    if (filter.level !== 'all' && entry.level !== filter.level) return false;
    if (filter.type !== 'all' && entry.kind !== filter.type) return false;
    return needle === '' || viewText(view).toLowerCase().includes(needle);
  });
}
