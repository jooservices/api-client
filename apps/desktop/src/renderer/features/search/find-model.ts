import type { FindMatch, FindSelection, FindSpecView } from './api.js';

export type FindField = FindSpecView['fields'][number];
export type FindKind = FindSpecView['kinds'][number];

/** Everything the panel asks the user for. */
export interface FindForm {
  readonly find: string;
  readonly replace: string;
  readonly regex: boolean;
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
  readonly fields: readonly FindField[];
  readonly kinds: readonly FindKind[];
  /** A collection or folder to limit the search to; empty means the whole workspace. */
  readonly scopeId: string;
}

export const emptyForm: FindForm = {
  find: '',
  replace: '',
  regex: false,
  caseSensitive: false,
  wholeWord: false,
  fields: [],
  kinds: [],
  scopeId: '',
};

export const FIELD_CHOICES: readonly { readonly id: FindField; readonly label: string }[] = [
  { id: 'name', label: 'findReplace.fields.name' },
  { id: 'description', label: 'findReplace.fields.description' },
  { id: 'url', label: 'findReplace.fields.url' },
  { id: 'headers', label: 'findReplace.fields.headers' },
  { id: 'body', label: 'findReplace.fields.body' },
];

export const KIND_CHOICES: readonly { readonly id: FindKind; readonly label: string }[] = [
  { id: 'collection', label: 'search.group.collection' },
  { id: 'folder', label: 'search.group.folder' },
  { id: 'request', label: 'search.group.request' },
];

/** The spec the main process is asked about. */
export function specOf(form: FindForm): FindSpecView {
  return {
    find: form.find,
    replace: form.replace,
    regex: form.regex,
    caseSensitive: form.caseSensitive,
    wholeWord: form.wholeWord,
    fields: [...form.fields],
    kinds: [...form.kinds],
    ...(form.scopeId === '' ? {} : { scopeId: form.scopeId }),
  };
}

/** The list with the value added when it is absent and removed when it is there. */
export function toggled<T>(list: readonly T[], value: T): readonly T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/** The key that tells one match from the others: an element and the field of it. */
export function matchKey(match: Pick<FindMatch, 'elementId' | 'field'>): string {
  return `${match.elementId}:${match.field}`;
}

export interface ElementMatches {
  readonly elementId: string;
  readonly name: string;
  readonly matches: FindMatch[];
}

/** The matches grouped by element, in the order the elements first appear. */
export function groupByElement(matches: readonly FindMatch[]): readonly ElementMatches[] {
  const groups = new Map<string, ElementMatches>();
  for (const match of matches) {
    const group = groups.get(match.elementId);
    if (group === undefined)
      groups.set(match.elementId, { elementId: match.elementId, name: match.name, matches: [match] });
    else group.matches.push(match);
  }
  return [...groups.values()];
}

/** The matches that are not unticked, as the selection the main process replaces. */
export function selectionOf(matches: readonly FindMatch[], unticked: ReadonlySet<string>): FindSelection {
  return matches
    .filter((match) => !unticked.has(matchKey(match)))
    .map(({ elementId, field }) => ({ elementId, field }));
}
