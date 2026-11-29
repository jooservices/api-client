import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import {
  collectionsChangeChannel,
  collectionsCreateChannel,
  collectionsOverviewChannel,
  collectionsTreeChannel,
  nodeSchema,
} from '../../../shared/collection-channels.js';
import {
  savedRequestCopyChannel,
  savedRequestRemoveChannel,
  savedRequestUndoChannel,
} from '../../../shared/saved-request-channels.js';

export type NodeView = z.infer<typeof nodeSchema>;
export type CollectionChange = z.infer<typeof collectionsChangeChannel.request>;
export type OverviewView = Extract<z.infer<typeof collectionsOverviewChannel.response>, { ok: true }>['value'];

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly message: string };

export interface CollectionsApi {
  readonly tree: (workspaceId: string) => Promise<readonly NodeView[]>;
  readonly create: (workspaceId: string, name: string) => Promise<Outcome<NodeView>>;
  readonly change: (change: CollectionChange) => Promise<Outcome<{ id: string }>>;
  readonly overview: (id: string) => Promise<Outcome<OverviewView>>;
  /** Copies elements with everything below them to the end of the target. */
  readonly copy: (
    ids: readonly string[],
    targetParentId: string,
    asCopy: boolean,
  ) => Promise<Outcome<{ ids: string[] }>>;
  /** Deletes an element; the token undoes it. */
  readonly remove: (id: string) => Promise<Outcome<{ token: string; id: string; name: string }>>;
  readonly undo: (token: string) => Promise<Outcome<{ id: string }>>;
}

type Answer<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const outcome = <T>(answer: Answer<T>): Outcome<T> => (answer.ok ? answer : { ok: false, message: answer.message });

/** The collection calls of the main process as plain functions that answer with an outcome. */
export function createCollectionsApi(invoke: Invoke): CollectionsApi {
  const call = createClient(invoke);
  return {
    tree: async (workspaceId) => (await call(collectionsTreeChannel, { workspaceId })).nodes,
    create: async (workspaceId, name) => outcome(await call(collectionsCreateChannel, { workspaceId, name })),
    change: async (change) => outcome(await call(collectionsChangeChannel, change)),
    overview: async (id) => outcome(await call(collectionsOverviewChannel, { id })),
    copy: async (ids, targetParentId, asCopy) =>
      outcome(await call(savedRequestCopyChannel, { ids: [...ids], targetParentId, asCopy })),
    remove: async (id) => outcome(await call(savedRequestRemoveChannel, { id })),
    undo: async (token) => outcome(await call(savedRequestUndoChannel, { token })),
  };
}
