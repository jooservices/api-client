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

/** The catalogue key of the heading of a group of results. */
export function groupTitleKey(kind: SearchGroup['kind']): string {
  return `search.group.${kind}`;
}

/** The catalogue key of the name of the field the text was found in. */
export function fieldTitleKey(field: SearchHit['field']): string {
  return `search.field.${field}`;
}
