import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

/** The statuses a collection can have, with the label shown for each; the workspaces module accepts the same values. */
export const COLLECTION_STATUS_OPTIONS = [
  { value: 'draft', label: 'Draft' },
  { value: 'in-review', label: 'In review' },
  { value: 'stable', label: 'Stable' },
  { value: 'deprecated', label: 'Deprecated' },
] as const;

/** The label of a status; an unknown value is shown as it is. */
export const statusLabel = (status: string): string =>
  COLLECTION_STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status;

export const nodeSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  parentId: z.string().optional(),
  kind: z.enum(['collection', 'folder', 'request']),
  name: z.string(),
  position: z.number(),
  description: z.string(),
  tags: z.array(z.string()).readonly(),
  status: z.string(),
  method: z.string().optional(),
  protocol: z.string().optional(),
  createdAt: z.string(),
  modifiedAt: z.string(),
});

const overviewSchema = z.object({
  node: nodeSchema,
  requestCount: z.number(),
  folderCount: z.number(),
  recentRuns: z.array(z.string()).readonly(),
});

/** Every collection call answers with a value or with the code and message of the refusal. */
export const result = <T extends z.ZodType>(value: T) =>
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), value }),
    z.object({ ok: z.literal(false), code: z.string(), message: z.string() }),
  ]);

const change = z.discriminatedUnion('action', [
  z.object({ action: z.literal('addFolder'), parentId: z.string(), name: z.string() }),
  z.object({ action: z.literal('addRequest'), parentId: z.string(), name: z.string(), method: z.string().optional() }),
  z.object({ action: z.literal('rename'), id: z.string(), name: z.string() }),
  z.object({ action: z.literal('description'), id: z.string(), description: z.string() }),
  z.object({ action: z.literal('tags'), id: z.string(), tags: z.array(z.string()) }),
  z.object({ action: z.literal('status'), id: z.string(), status: z.string() }),
  z.object({ action: z.literal('delete'), id: z.string() }),
  z.object({ action: z.literal('duplicate'), id: z.string() }),
  z.object({ action: z.literal('move'), id: z.string(), parentId: z.string().optional(), index: z.number() }),
  z.object({
    action: z.literal('sort'),
    workspaceId: z.string(),
    parentId: z.string().optional(),
    by: z.enum(['name', 'method']),
  }),
]);

export const collectionsTreeChannel = defineChannel(
  'collections.tree',
  z.object({ workspaceId: z.string() }),
  z.object({ nodes: z.array(nodeSchema) }),
);

export const collectionsCreateChannel = defineChannel(
  'collections.create',
  z.object({ workspaceId: z.string(), name: z.string() }),
  result(nodeSchema),
);

/** The id is the new node for additions and duplicates, the changed node otherwise. */
export const collectionsChangeChannel = defineChannel(
  'collections.change',
  change,
  result(z.object({ id: z.string() })),
);

export const collectionsOverviewChannel = defineChannel(
  'collections.overview',
  z.object({ id: z.string() }),
  result(overviewSchema),
);

export const collectionChannels = [
  collectionsTreeChannel,
  collectionsCreateChannel,
  collectionsChangeChannel,
  collectionsOverviewChannel,
] as const;
