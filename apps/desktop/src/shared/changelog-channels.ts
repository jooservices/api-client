import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { result } from './collection-channels.js';

const field = z.object({ path: z.string(), before: z.unknown(), after: z.unknown() });

const elementChange = z.object({
  id: z.string(),
  kind: z.enum(['created', 'changed', 'deleted']),
  name: z.string(),
  fields: z.array(field).readonly(),
});

const entry = z.object({
  id: z.string(),
  at: z.string(),
  profileName: z.string(),
  summary: z.string(),
  revertedTo: z.string().optional(),
  changes: z.array(elementChange).readonly(),
});

/** The changelog of a collection, newest first. */
export const changelogListChannel = defineChannel(
  'changelog.list',
  z.object({ collectionId: z.string() }),
  result(z.object({ entries: z.array(entry).readonly() })),
);

/** Returns the collection to the state right after the entry, as a new change. */
export const changelogRevertChannel = defineChannel(
  'changelog.revert',
  z.object({ entryId: z.string() }),
  result(z.object({})),
);

const trashEntry = z.object({
  id: z.string(),
  name: z.string(),
  deletedAt: z.string(),
  deletedBy: z.string(),
  requestCount: z.number(),
});

/** The deleted collections of a workspace; items older than the retention period are purged first. */
export const trashListChannel = defineChannel(
  'trash.list',
  z.object({ workspaceId: z.string() }),
  result(z.object({ items: z.array(trashEntry), retentionDays: z.number() })),
);

export const trashRecoverChannel = defineChannel(
  'trash.recover',
  z.object({ id: z.string() }),
  result(z.object({ id: z.string() })),
);

export const trashDeleteChannel = defineChannel('trash.delete', z.object({ id: z.string() }), result(z.object({})));

export const changelogChannels = [
  changelogListChannel,
  changelogRevertChannel,
  trashListChannel,
  trashRecoverChannel,
  trashDeleteChannel,
] as const;
