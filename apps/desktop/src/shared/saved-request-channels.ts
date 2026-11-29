import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { nodeSchema, result } from './collection-channels.js';

/** Save a request into a collection or folder, with its content as the text of a saved request. */
export const savedRequestSaveChannel = defineChannel(
  'requests.save',
  z.object({
    parentId: z.string(),
    name: z.string(),
    description: z.string(),
    method: z.string(),
    content: z.string(),
  }),
  result(nodeSchema),
);

export const savedRequestUpdateChannel = defineChannel(
  'requests.update',
  z.object({ id: z.string(), name: z.string(), method: z.string(), content: z.string() }),
  result(nodeSchema),
);

export const savedRequestReadChannel = defineChannel(
  'requests.read',
  z.object({ id: z.string() }),
  result(z.object({ node: nodeSchema, content: z.string().optional(), createdBy: z.string().optional() })),
);

export const savedRequestCopyChannel = defineChannel(
  'requests.copy',
  z.object({ ids: z.array(z.string()), targetParentId: z.string(), asCopy: z.boolean() }),
  result(z.object({ ids: z.array(z.string()) })),
);

/** Deletes an element and answers with the token that `requests.undo` needs. */
export const savedRequestRemoveChannel = defineChannel(
  'requests.remove',
  z.object({ id: z.string() }),
  result(z.object({ token: z.string(), id: z.string(), name: z.string() })),
);

export const savedRequestUndoChannel = defineChannel(
  'requests.undo',
  z.object({ token: z.string() }),
  result(z.object({ id: z.string() })),
);

export const savedRequestChannels = [
  savedRequestSaveChannel,
  savedRequestUpdateChannel,
  savedRequestReadChannel,
  savedRequestCopyChannel,
  savedRequestRemoveChannel,
  savedRequestUndoChannel,
] as const;
