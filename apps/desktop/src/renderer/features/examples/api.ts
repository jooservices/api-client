import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import {
  draftSchema,
  examplesBlankChannel,
  examplesChangeChannel,
  examplesCreateChannel,
  examplesFromResponseChannel,
  examplesListChannel,
  examplesTryChannel,
  examplesUpdateChannel,
  exampleSchema,
} from '../../../shared/example-channels.js';
import type { Outcome } from '../collections/api.js';

export type ExampleView = z.infer<typeof exampleSchema>;
export type ExampleDraftView = z.infer<typeof draftSchema>;
type FromResponse = z.infer<typeof examplesFromResponseChannel.request>;

/** The examples of saved requests as plain functions. */
export interface ExamplesApi {
  readonly list: (requestId: string) => Promise<Outcome<readonly ExampleView[]>>;
  /** The starting point of Add example: the request as saved and an empty 200 response. */
  readonly blank: (requestId: string) => Promise<Outcome<ExampleDraftView>>;
  readonly create: (requestId: string, draft: ExampleDraftView) => Promise<Outcome<ExampleView>>;
  /** Save as example: the request as it was sent and the response as it came back. */
  readonly fromResponse: (input: FromResponse) => Promise<Outcome<ExampleView>>;
  readonly update: (id: string, draft: ExampleDraftView) => Promise<Outcome<ExampleView>>;
  readonly rename: (id: string, name: string) => Promise<Outcome<{ id: string }>>;
  readonly duplicate: (id: string) => Promise<Outcome<{ id: string }>>;
  readonly remove: (id: string) => Promise<Outcome<{ id: string }>>;
  /** The request of an example, to open in a new tab and send. */
  readonly tryExample: (id: string) => Promise<Outcome<{ title: string; request: string }>>;
}

type Answer<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

const outcome = <T>(answer: Answer<T>): Outcome<T> => (answer.ok ? answer : { ok: false, message: answer.message });

export function createExamplesApi(invoke: Invoke): ExamplesApi {
  const call = createClient(invoke);
  return {
    list: async (requestId) => {
      const answer = outcome(await call(examplesListChannel, { requestId }));
      return answer.ok ? { ok: true, value: answer.value.examples } : answer;
    },
    blank: async (requestId) => outcome(await call(examplesBlankChannel, { requestId })),
    create: async (requestId, draft) => outcome(await call(examplesCreateChannel, { requestId, draft })),
    fromResponse: async (input) => outcome(await call(examplesFromResponseChannel, input)),
    update: async (id, draft) => outcome(await call(examplesUpdateChannel, { id, draft })),
    rename: async (id, name) => outcome(await call(examplesChangeChannel, { action: 'rename', id, name })),
    duplicate: async (id) => outcome(await call(examplesChangeChannel, { action: 'duplicate', id })),
    remove: async (id) => outcome(await call(examplesChangeChannel, { action: 'remove', id })),
    tryExample: async (id) => outcome(await call(examplesTryChannel, { id })),
  };
}
