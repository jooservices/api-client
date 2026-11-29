import { WorkspaceError } from './errors.js';

export const MAX_TAG_LENGTH = 30;
export const MAX_TAGS = 20;

export const COLLECTION_STATUSES = ['draft', 'in-review', 'stable', 'deprecated'] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];

export function isCollectionStatus(value: string): value is CollectionStatus {
  return (COLLECTION_STATUSES as readonly string[]).includes(value);
}

/**
 * The tags of a collection: free text, trimmed, inner spaces collapsed, empty ones dropped and duplicates removed
 * ignoring case (the first spelling wins). A tag has at most MAX_TAG_LENGTH characters and a collection MAX_TAGS tags.
 */
export function normaliseTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, ' ');
    if (tag === '' || seen.has(tag.toLowerCase())) continue;
    if (tag.length > MAX_TAG_LENGTH) {
      throw new WorkspaceError('INVALID_TAG', `A tag has at most ${String(MAX_TAG_LENGTH)} characters.`);
    }
    seen.add(tag.toLowerCase());
    result.push(tag);
  }
  if (result.length > MAX_TAGS) {
    throw new WorkspaceError('INVALID_TAG', `A collection has at most ${String(MAX_TAGS)} tags.`);
  }
  return result;
}
