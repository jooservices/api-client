import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { result } from './collection-channels.js';

const kind = z.enum(['collection', 'folder', 'request']);
const field = z.enum(['name', 'description', 'url', 'headers', 'body', 'scripts']);

const hit = z.object({
  id: z.string(),
  kind,
  name: z.string(),
  path: z.array(z.string()).readonly(),
  method: z.string().optional(),
  field,
  snippet: z.string(),
});

const answer = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('command'), text: z.string() }),
  z.object({
    mode: z.literal('search'),
    groups: z.array(z.object({ kind, hits: z.array(hit).readonly() })).readonly(),
  }),
]);

/** The search box: names, descriptions and URLs, and bodies, headers and scripts when asked for. */
export const searchQueryChannel = defineChannel(
  'search.query',
  z.object({
    workspaceId: z.string(),
    text: z.string(),
    bodies: z.boolean(),
    headers: z.boolean(),
    scripts: z.boolean(),
  }),
  answer,
);

const replaceField = z.enum(['name', 'description', 'url', 'headers', 'body']);

const spec = z.object({
  find: z.string(),
  replace: z.string(),
  regex: z.boolean(),
  caseSensitive: z.boolean(),
  wholeWord: z.boolean(),
  fields: z.array(replaceField),
  kinds: z.array(kind),
  scopeId: z.string().optional(),
});

const match = z.object({
  elementId: z.string(),
  name: z.string(),
  kind,
  field: replaceField,
  count: z.number(),
  before: z.string(),
  after: z.string(),
  skipped: z.boolean(),
});

const skipped = z.array(z.object({ id: z.string(), name: z.string() })).readonly();

const input = {
  workspaceId: z.string(),
  spec,
  /** Elements with unsaved edits: they are listed and left alone. */
  unsaved: z.array(z.string()),
};

export const findPreviewChannel = defineChannel(
  'find.preview',
  z.object(input),
  result(
    z.object({
      matches: z.array(match).readonly(),
      total: z.number(),
      elements: z.number(),
      skipped,
    }),
  ),
);

/** Replaces the selected matches (every match when `selection` is absent) as one change. */
export const findReplaceChannel = defineChannel(
  'find.replace',
  z.object({
    ...input,
    selection: z.array(z.object({ elementId: z.string(), field: replaceField })).optional(),
  }),
  result(
    z.object({
      replaced: z.number(),
      elements: z.number(),
      skipped,
      entryIds: z.array(z.string()).readonly(),
    }),
  ),
);

export const findUndoChannel = defineChannel(
  'find.undo',
  z.object({ entryIds: z.array(z.string()) }),
  result(z.object({})),
);

export const searchChannels = [searchQueryChannel, findPreviewChannel, findReplaceChannel, findUndoChannel] as const;
