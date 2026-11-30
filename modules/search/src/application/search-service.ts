import { DEFAULT_OPTIONS, parseSearchQuery, type ElementKind, type SearchOptions } from '../domain/index.js';
import type { SearchHit, SearchIndex } from './ports.js';

export const SEARCH_LIMIT = 50;

export interface SearchGroup {
  readonly kind: ElementKind;
  readonly hits: readonly SearchHit[];
}

export type SearchAnswer =
  | { readonly mode: 'command'; readonly text: string }
  | { readonly mode: 'search'; readonly groups: readonly SearchGroup[] };

const ORDER: readonly ElementKind[] = ['collection', 'folder', 'request'];

/** The search of the workspace: what the user typed in, answered as groups by element type. */
export class SearchService {
  public constructor(private readonly index: SearchIndex) {}

  public search(workspaceId: string, raw: string, options: SearchOptions = DEFAULT_OPTIONS): SearchAnswer {
    const query = parseSearchQuery(raw);
    if (query.mode === 'command') return { mode: 'command', text: query.text };
    const hits = query.terms.length === 0 ? [] : this.index.search(workspaceId, query, options, SEARCH_LIMIT);
    return {
      mode: 'search',
      groups: ORDER.map((kind) => ({ kind, hits: hits.filter((hit) => hit.kind === kind) })).filter(
        (group) => group.hits.length > 0,
      ),
    };
  }
}
