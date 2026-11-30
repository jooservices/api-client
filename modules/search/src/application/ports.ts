import type { ElementKind, ParsedQuery, SearchField, SearchOptions } from '../domain/index.js';

export interface SearchHit {
  readonly id: string;
  readonly kind: ElementKind;
  readonly name: string;
  /** Names of the collection and folders above the element, outermost first. */
  readonly path: readonly string[];
  readonly method: string | undefined;
  /** The first field that holds a term, and a short text around it. */
  readonly field: SearchField;
  readonly snippet: string;
}

export interface SearchIndex {
  /** The best matches in the workspace, best first, at most `limit`. */
  search(workspaceId: string, query: ParsedQuery, options: SearchOptions, limit: number): SearchHit[];
}
