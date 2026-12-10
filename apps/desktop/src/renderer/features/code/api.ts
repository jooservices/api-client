import { createClient, type Invoke } from '@api-client/ipc';
import type { SendInputMessage } from '../../../shared/execution-channels.js';
import {
  snippetGenerateChannel,
  snippetStateGetChannel,
  snippetStateSetChannel,
  snippetTargetsChannel,
  type SnippetSettingsMessage,
  type SnippetStateMessage,
  type SnippetTargetMessage,
} from '../../../shared/snippet-channels.js';

export type SnippetTarget = SnippetTargetMessage;
export type SnippetSettings = SnippetSettingsMessage;
type SnippetOutcome = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly message: string };

/** The Code panel's view of the main process, as plain functions. */
export interface SnippetApi {
  targets(): Promise<readonly SnippetTarget[]>;
  generate(input: {
    readonly request: SendInputMessage;
    readonly target: string;
    readonly settings: SnippetSettings;
    readonly reveal: boolean;
  }): Promise<SnippetOutcome>;
  /** The language and the settings the profile remembers. */
  state(): Promise<SnippetStateMessage>;
  remember(state: SnippetStateMessage): Promise<void>;
}

export function createSnippetApi(invoke: Invoke): SnippetApi {
  const call = createClient(invoke);
  return {
    targets: async () => (await call(snippetTargetsChannel, {})).targets,
    generate: (input) => call(snippetGenerateChannel, input),
    state: () => call(snippetStateGetChannel, {}),
    remember: async (state) => {
      await call(snippetStateSetChannel, state);
    },
  };
}
