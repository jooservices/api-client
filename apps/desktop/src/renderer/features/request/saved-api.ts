import { createClient, type Invoke } from '@api-client/ipc';
import {
  savedRequestReadChannel,
  savedRequestSaveChannel,
  savedRequestUpdateChannel,
} from '../../../shared/saved-request-channels.js';
import type { NodeView, Outcome } from '../collections/api.js';

export interface SavedContent {
  readonly node: NodeView;
  /** Undefined for a request that was added to the tree and never saved with content. */
  readonly content?: string | undefined;
  readonly createdBy?: string | undefined;
}

interface SaveInput {
  readonly parentId: string;
  readonly name: string;
  readonly description: string;
  readonly method: string;
  readonly content: string;
}

interface UpdateInput {
  readonly name: string;
  readonly method: string;
  readonly content: string;
}

/** Reading, saving and updating saved requests, as plain functions. */
export interface SavedApi {
  readonly read: (id: string) => Promise<Outcome<SavedContent>>;
  readonly save: (input: SaveInput) => Promise<Outcome<NodeView>>;
  readonly update: (id: string, input: UpdateInput) => Promise<Outcome<NodeView>>;
}

type Answer<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const outcome = <T>(answer: Answer<T>): Outcome<T> => (answer.ok ? answer : { ok: false, message: answer.message });

export function createSavedApi(invoke: Invoke): SavedApi {
  const call = createClient(invoke);
  return {
    read: async (id) => outcome(await call(savedRequestReadChannel, { id })),
    save: async (input) => outcome(await call(savedRequestSaveChannel, input)),
    update: async (id, input) => outcome(await call(savedRequestUpdateChannel, { id, ...input })),
  };
}
