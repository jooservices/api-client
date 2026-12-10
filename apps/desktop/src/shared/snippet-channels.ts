import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { sendInput } from './execution-channels.js';

const target = z.object({
  id: z.string(),
  language: z.string(),
  variant: z.string(),
  label: z.string(),
  syntax: z.string(),
});

/** The per-language settings of the Code panel (FR-REQ-10-4). */
const snippetSettingsSchema = z.object({
  indentType: z.enum(['space', 'tab']),
  indentCount: z.number().int().min(1).max(8),
  trimBody: z.boolean(),
  followRedirects: z.boolean(),
  timeoutMs: z.number().int().min(0).max(3_600_000),
  includeCookies: z.boolean(),
});

const state = z.object({ target: z.string(), settings: snippetSettingsSchema });

/** The targets of the language dropdown (FR-REQ-10-1). */
export const snippetTargetsChannel = defineChannel(
  'snippet.targets',
  z.object({}),
  z.object({ targets: z.array(target) }),
);

/**
 * The snippet of a request for a target. The main process puts the variables in (a secret gives a mask unless
 * `reveal`), adds the authorization and the stored cookies, and answers with the text or the reason there is none.
 */
export const snippetGenerateChannel = defineChannel(
  'snippet.generate',
  z.object({ request: sendInput, target: z.string(), settings: snippetSettingsSchema, reveal: z.boolean() }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), text: z.string() }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
);

/** The last language and the settings of the Code panel, as the profile remembers them (FR-REQ-10-4). */
export const snippetStateGetChannel = defineChannel('snippet.state.get', z.object({}), state);

/** Remembers the language and the settings of the Code panel. */
export const snippetStateSetChannel = defineChannel('snippet.state.set', state, z.object({}));

export const snippetChannels = [
  snippetTargetsChannel,
  snippetGenerateChannel,
  snippetStateGetChannel,
  snippetStateSetChannel,
] as const;

export type SnippetSettingsMessage = z.infer<typeof snippetSettingsSchema>;
export type SnippetStateMessage = z.infer<typeof state>;
export type SnippetTargetMessage = z.infer<typeof target>;
