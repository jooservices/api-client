import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { result } from './collection-channels.js';

const headerSchema = z.object({ key: z.string(), value: z.string() });

const responseSchema = z.object({
  status: z.number(),
  statusText: z.string(),
  headers: z.array(headerSchema),
  body: z.string(),
  format: z.enum(['json', 'xml', 'html', 'text', 'raw']),
});

export const draftSchema = z.object({
  name: z.string(),
  description: z.string(),
  request: z.string(),
  response: responseSchema,
});

export const exampleSchema = draftSchema.extend({
  id: z.string(),
  requestId: z.string(),
  createdAt: z.string(),
  modifiedAt: z.string(),
});

/** The examples of one saved request, oldest first. */
export const examplesListChannel = defineChannel(
  'examples.list',
  z.object({ requestId: z.string() }),
  result(z.object({ examples: z.array(exampleSchema) })),
);

/** The starting point of Add example: the request as saved and an empty 200 response. */
export const examplesBlankChannel = defineChannel(
  'examples.blank',
  z.object({ requestId: z.string() }),
  result(draftSchema),
);

export const examplesCreateChannel = defineChannel(
  'examples.create',
  z.object({ requestId: z.string(), draft: draftSchema }),
  result(exampleSchema),
);

/** Save as example: the request as it was sent and the response as it came back. */
export const examplesFromResponseChannel = defineChannel(
  'examples.fromResponse',
  z.object({ requestId: z.string(), request: z.string(), response: responseSchema.omit({ format: true }) }),
  result(exampleSchema),
);

export const examplesUpdateChannel = defineChannel(
  'examples.update',
  z.object({ id: z.string(), draft: draftSchema }),
  result(exampleSchema),
);

export const examplesChangeChannel = defineChannel(
  'examples.change',
  z.discriminatedUnion('action', [
    z.object({ action: z.literal('rename'), id: z.string(), name: z.string() }),
    z.object({ action: z.literal('duplicate'), id: z.string() }),
    z.object({ action: z.literal('remove'), id: z.string() }),
  ]),
  result(z.object({ id: z.string() })),
);

/** Try: the request of the example to open in a new tab and send. */
export const examplesTryChannel = defineChannel(
  'examples.try',
  z.object({ id: z.string() }),
  result(z.object({ title: z.string(), request: z.string() })),
);

export const exampleChannels = [
  examplesListChannel,
  examplesBlankChannel,
  examplesCreateChannel,
  examplesFromResponseChannel,
  examplesUpdateChannel,
  examplesChangeChannel,
  examplesTryChannel,
] as const;
