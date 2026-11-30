import type { Router } from '@api-client/ipc';
import type { SearchService } from '@api-client/search';
import { FindError, type FindReplaceService, type FindSpec } from '@api-client/workspaces';
import {
  findPreviewChannel,
  findReplaceChannel,
  findUndoChannel,
  searchQueryChannel,
} from '../shared/search-channels.js';
import { guard } from './workspaces-ipc.js';

type Outcome<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: string; readonly message: string };

/** A find that cannot run (empty text, a pattern that is not valid) is an answer the window shows, not a failure. */
function guardFind<T>(action: () => T): Outcome<T> {
  try {
    return guard(action);
  } catch (error) {
    if (error instanceof FindError) return { ok: false, code: error.problem, message: error.message };
    throw error;
  }
}

interface WireSpec extends Omit<FindSpec, 'scopeId'> {
  readonly scopeId?: string | undefined;
}

const toSpec = (spec: WireSpec): FindSpec => ({ ...spec, scopeId: spec.scopeId });

/** Registers the search box and the find and replace channels. */
export function registerSearchChannels(
  router: Router,
  services: { readonly search: SearchService; readonly findReplace: FindReplaceService },
  author: () => string,
): void {
  const { search, findReplace } = services;
  router.register(searchQueryChannel, ({ workspaceId, text, bodies, headers, scripts }) =>
    Promise.resolve(search.search(workspaceId, text, { bodies, headers, scripts })),
  );
  router.register(findPreviewChannel, ({ workspaceId, spec, unsaved }) =>
    Promise.resolve(guardFind(() => findReplace.preview(workspaceId, toSpec(spec), new Set(unsaved)))),
  );
  router.register(findReplaceChannel, ({ workspaceId, spec, unsaved, selection }) =>
    Promise.resolve(
      guardFind(() => findReplace.replace(workspaceId, toSpec(spec), selection, new Set(unsaved), author())),
    ),
  );
  router.register(findUndoChannel, ({ entryIds }) =>
    Promise.resolve(
      guard(() => {
        findReplace.undo(entryIds, author());
        return {};
      }),
    ),
  );
}
