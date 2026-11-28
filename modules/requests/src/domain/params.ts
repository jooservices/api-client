import { parseUrl, serializeUrl } from './url.js';

export interface Param {
  readonly enabled: boolean;
  readonly key: string;
  readonly value: string;
  readonly description: string;
}

export interface PathVariable {
  readonly key: string;
  readonly value: string;
  readonly description: string;
}

interface Pair {
  readonly key: string;
  readonly value: string;
}

const isBlank = (param: Pair): boolean => param.key === '' && param.value === '';

function splitQuery(query: string | undefined): Pair[] {
  if (query === undefined || query === '') return [];
  return query.split('&').map((part) => {
    const at = part.indexOf('=');
    return at === -1 ? { key: part, value: '' } : { key: part.slice(0, at), value: part.slice(at + 1) };
  });
}

/**
 * URL to table (FR-REQ-02-3): the enabled rows follow the query string in order, keeping their descriptions; rows the
 * user switched off stay where they are.
 */
export function mergeQuery(existing: readonly Param[], query: string | undefined): Param[] {
  const pairs = splitQuery(query);
  let next = 0;
  const merged: Param[] = [];
  for (const row of existing) {
    if (!row.enabled) {
      merged.push(row);
      continue;
    }
    const pair = pairs[next];
    if (pair === undefined) continue;
    next += 1;
    merged.push({ ...row, key: pair.key, value: pair.value });
  }
  for (const pair of pairs.slice(next)) merged.push({ enabled: true, description: '', ...pair });
  return merged;
}

/** Table to URL: only enabled rows with a key or a value are part of the query string. */
export function replaceQuery(url: string, params: readonly Param[]): string {
  const query = params
    .filter((param) => param.enabled && !isBlank(param))
    .map((param) => `${param.key}=${param.value}`)
    .join('&');
  return serializeUrl({ ...parseUrl(url), query: query === '' ? undefined : query });
}

const PATH_VARIABLE = /^:([A-Za-z_][A-Za-z0-9_-]*)$/;

/** The names of the `:name` path variables of a URL, in order and without repeats. */
export function pathVariableNames(url: string): string[] {
  const names = parseUrl(url)
    .path.split('/')
    .flatMap((segment) => PATH_VARIABLE.exec(segment)?.slice(1) ?? []);
  return [...new Set(names)];
}

/** The path variables table for a URL: known names keep their value and description, new names start empty. */
export function syncPathVariables(existing: readonly PathVariable[], url: string): PathVariable[] {
  return pathVariableNames(url).map(
    (key) => existing.find((row) => row.key === key) ?? { key, value: '', description: '' },
  );
}

/** Bulk edit text for a table: `key:value` lines, `//` in front of a disabled line (FR-REQ-03-2). */
export function toBulkText(params: readonly Param[]): string {
  return params
    .filter((param) => !isBlank(param))
    .map((param) => `${param.enabled ? '' : '//'}${param.key}:${param.value}`)
    .join('\n');
}

/** The table for bulk edit text; descriptions of rows with the same key are kept. */
export function fromBulkText(text: string, previous: readonly Param[]): Param[] {
  return text
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => {
      const disabled = line.startsWith('//');
      const body = disabled ? line.slice(2) : line;
      const at = body.indexOf(':');
      const key = at === -1 ? body : body.slice(0, at);
      return {
        enabled: !disabled,
        key,
        value: at === -1 ? '' : body.slice(at + 1),
        description: previous.find((row) => row.key === key)?.description ?? '',
      };
    });
}
