import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import {
  changelogListChannel,
  changelogRevertChannel,
  trashDeleteChannel,
  trashListChannel,
  trashRecoverChannel,
} from '../../../shared/changelog-channels.js';
import type { Outcome } from '../collections/api.js';

export type ChangelogEntryView = Extract<
  z.infer<typeof changelogListChannel.response>,
  { ok: true }
>['value']['entries'][number];
export type TrashView = Extract<z.infer<typeof trashListChannel.response>, { ok: true }>['value'];

export interface ChangelogApi {
  readonly list: (collectionId: string) => Promise<Outcome<{ entries: readonly ChangelogEntryView[] }>>;
  /** Returns the collection to the state right after the entry, as a new change. */
  readonly revert: (entryId: string) => Promise<Outcome<Record<string, never>>>;
  readonly trash: (workspaceId: string) => Promise<Outcome<TrashView>>;
  readonly recover: (id: string) => Promise<Outcome<{ id: string }>>;
  readonly deleteForever: (id: string) => Promise<Outcome<Record<string, never>>>;
}

type Answer<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const outcome = <T>(answer: Answer<T>): Outcome<T> => (answer.ok ? answer : { ok: false, message: answer.message });

/** The changelog and trash calls of the main process as plain functions that answer with an outcome. */
export function createChangelogApi(invoke: Invoke): ChangelogApi {
  const call = createClient(invoke);
  return {
    list: async (collectionId) => outcome(await call(changelogListChannel, { collectionId })),
    revert: async (entryId) => outcome(await call(changelogRevertChannel, { entryId })),
    trash: async (workspaceId) => outcome(await call(trashListChannel, { workspaceId })),
    recover: async (id) => outcome(await call(trashRecoverChannel, { id })),
    deleteForever: async (id) => outcome(await call(trashDeleteChannel, { id })),
  };
}
