import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import {
  findPreviewChannel,
  findReplaceChannel,
  findUndoChannel,
  searchQueryChannel,
} from '../../../shared/search-channels.js';
import type { Outcome } from '../collections/api.js';

export type SearchAnswer = z.infer<typeof searchQueryChannel.response>;
export type SearchGroup = Extract<SearchAnswer, { mode: 'search' }>['groups'][number];
export type SearchHit = SearchGroup['hits'][number];
export type FindSpecView = z.infer<typeof findPreviewChannel.request>['spec'];
export type FindPreview = Extract<z.infer<typeof findPreviewChannel.response>, { ok: true }>['value'];
export type FindMatch = FindPreview['matches'][number];
export type FindReplaced = Extract<z.infer<typeof findReplaceChannel.response>, { ok: true }>['value'];
export type FindSelection = NonNullable<z.infer<typeof findReplaceChannel.request>['selection']>;

/** What the search box also looks through besides names, descriptions and URLs. */
export interface SearchScope {
  readonly bodies: boolean;
  readonly headers: boolean;
  readonly scripts: boolean;
}

/** The search box and the find and replace panel as plain functions. */
export interface SearchApi {
  readonly query: (workspaceId: string, text: string, scope: SearchScope) => Promise<SearchAnswer>;
  readonly preview: (
    workspaceId: string,
    spec: FindSpecView,
    unsaved: readonly string[],
  ) => Promise<Outcome<FindPreview>>;
  /** Replaces the selected matches, or every match when there is no selection. */
  readonly replace: (
    workspaceId: string,
    spec: FindSpecView,
    unsaved: readonly string[],
    selection?: FindSelection,
  ) => Promise<Outcome<FindReplaced>>;
  readonly undo: (entryIds: readonly string[]) => Promise<Outcome<object>>;
}

type Answer<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const outcome = <T>(answer: Answer<T>): Outcome<T> => (answer.ok ? answer : { ok: false, message: answer.message });

export function createSearchApi(invoke: Invoke): SearchApi {
  const call = createClient(invoke);
  return {
    query: (workspaceId, text, scope) => call(searchQueryChannel, { workspaceId, text, ...scope }),
    preview: async (workspaceId, spec, unsaved) =>
      outcome(await call(findPreviewChannel, { workspaceId, spec, unsaved: [...unsaved] })),
    replace: async (workspaceId, spec, unsaved, selection) =>
      outcome(
        await call(findReplaceChannel, {
          workspaceId,
          spec,
          unsaved: [...unsaved],
          ...(selection === undefined ? {} : { selection }),
        }),
      ),
    undo: async (entryIds) => outcome(await call(findUndoChannel, { entryIds: [...entryIds] })),
  };
}
