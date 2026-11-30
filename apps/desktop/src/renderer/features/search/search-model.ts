import type { SearchAnswer, SearchGroup, SearchHit } from './api.js';

/** The text typed after a greater-than sign, which turns the search box into the command palette; none for a search. */
export function commandText(text: string): string | undefined {
  const typed = text.trimStart();
  return typed.startsWith('>') ? typed.slice(1) : undefined;
}

/** The groups of an answer; the answer to a command text has none. */
export function groupsOf(answer: SearchAnswer): readonly SearchGroup[] {
  return answer.mode === 'search' ? answer.groups : [];
}

/** Every hit in the order the groups show them, which is the order the arrow keys walk. */
export function flattenHits(groups: readonly SearchGroup[]): readonly SearchHit[] {
  return groups.flatMap((group) => group.hits);
}

const KIND_TITLES: Readonly<Record<SearchGroup['kind'], string>> = {
  collection: 'Collections',
  folder: 'Folders',
  request: 'Requests',
};

/** The heading of a group of results. */
export function groupTitle(kind: SearchGroup['kind']): string {
  return KIND_TITLES[kind];
}

const FIELD_TITLES: Readonly<Record<SearchHit['field'], string>> = {
  name: 'name',
  description: 'description',
  url: 'URL',
  headers: 'headers',
  body: 'body',
  scripts: 'scripts',
};

/** Where in the element the text was found. */
export function fieldTitle(field: SearchHit['field']): string {
  return FIELD_TITLES[field];
}
