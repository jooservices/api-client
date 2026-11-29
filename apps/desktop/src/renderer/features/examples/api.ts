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

/**
 * The outcome of a call. A refusal carries its message; a call that fails on the way (the application did not answer
 * or answered something unexpected) becomes a refusal too, so no call of the user interface rejects.
 */
async function settle<T>(call: () => Promise<Answer<T>>): Promise<Outcome<T>> {
  try {
    const answer = await call();
    return answer.ok ? answer : { ok: false, message: answer.message };
  } catch {
    return { ok: false, message: 'The application did not answer. Try again.' };
  }
}

export function createExamplesApi(invoke: Invoke): ExamplesApi {
  const call = createClient(invoke);
  return {
    list: async (requestId) => {
      const answer = await settle(() => call(examplesListChannel, { requestId }));
      return answer.ok ? { ok: true, value: answer.value.examples } : answer;
    },
    blank: (requestId) => settle(() => call(examplesBlankChannel, { requestId })),
    create: (requestId, draft) => settle(() => call(examplesCreateChannel, { requestId, draft })),
    fromResponse: (input) => settle(() => call(examplesFromResponseChannel, input)),
    update: (id, draft) => settle(() => call(examplesUpdateChannel, { id, draft })),
    rename: (id, name) => settle(() => call(examplesChangeChannel, { action: 'rename', id, name })),
    duplicate: (id) => settle(() => call(examplesChangeChannel, { action: 'duplicate', id })),
    remove: (id) => settle(() => call(examplesChangeChannel, { action: 'remove', id })),
    tryExample: (id) => settle(() => call(examplesTryChannel, { id })),
  };
}
