import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const template = z.enum(['blank', 'api-testing', 'api-design', 'mock-first']);

export const workspaceSchema = z.object({
  id: z.string(),
  profileId: z.string(),
  name: z.string(),
  description: z.string(),
  template,
  favourite: z.boolean(),
  tags: z.array(z.string()).readonly(),
  defaultEnvironment: z.string().optional(),
  themeColor: z.string().optional(),
  createdAt: z.string(),
  lastOpenedAt: z.string(),
});

export const documentSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  title: z.string(),
  body: z.string(),
  pinned: z.boolean(),
  createdAt: z.string(),
});

const kind = z.enum(['collection', 'request', 'environment', 'folder']);

const elementSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  kind,
  name: z.string(),
  createdAt: z.string(),
});

const overviewSchema = z.object({
  workspace: workspaceSchema,
  readme: documentSchema.optional(),
  documents: z.array(documentSchema),
  elements: z.array(elementSchema),
  counts: z.partialRecord(kind, z.number()),
  activity: z.array(z.object({ text: z.string(), at: z.string() })),
});

/** Every workspace call answers with a value or with the code and message of the refusal. */
const result = <T extends z.ZodType>(value: T) =>
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), value }),
    z.object({ ok: z.literal(false), code: z.string(), message: z.string() }),
  ]);

const change = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('rename'), name: z.string() }),
  z.object({ kind: z.literal('description'), description: z.string() }),
  z.object({ kind: z.literal('favourite'), favourite: z.boolean() }),
  z.object({ kind: z.literal('tags'), tags: z.array(z.string()) }),
  z.object({
    kind: z.literal('settings'),
    defaultEnvironment: z.string().optional(),
    themeColor: z.string().optional(),
  }),
  z.object({ kind: z.literal('open') }),
]);

const documentAction = z.discriminatedUnion('action', [
  z.object({ action: z.literal('create'), workspaceId: z.string(), title: z.string(), body: z.string() }),
  z.object({ action: z.literal('update'), id: z.string(), title: z.string(), body: z.string() }),
  z.object({ action: z.literal('pin'), id: z.string() }),
]);

export const workspacesListChannel = defineChannel(
  'workspaces.list',
  z.object({ filter: z.string() }),
  z.object({ recent: z.array(workspaceSchema), all: z.array(workspaceSchema) }),
);

export const workspacesCreateChannel = defineChannel(
  'workspaces.create',
  z.object({ name: z.string(), description: z.string(), template }),
  result(workspaceSchema),
);

export const workspacesChangeChannel = defineChannel(
  'workspaces.change',
  z.object({ id: z.string(), change }),
  result(workspaceSchema),
);

export const workspacesDuplicateChannel = defineChannel(
  'workspaces.duplicate',
  z.object({ id: z.string() }),
  result(workspaceSchema),
);

export const workspacesDeleteChannel = defineChannel(
  'workspaces.delete',
  z.object({ id: z.string(), confirmation: z.string() }),
  result(z.object({})),
);

export const workspacesOverviewChannel = defineChannel(
  'workspaces.overview',
  z.object({ id: z.string() }),
  result(overviewSchema),
);

export const workspacesDocumentChannel = defineChannel('workspaces.document', documentAction, result(documentSchema));

export const workspacesElementsChannel = defineChannel(
  'workspaces.elements',
  z.object({
    action: z.enum(['move', 'copy']),
    ids: z.array(z.string()),
    toWorkspaceId: z.string(),
  }),
  result(z.object({ count: z.number() })),
);

export const workspaceChannels = [
  workspacesListChannel,
  workspacesCreateChannel,
  workspacesChangeChannel,
  workspacesDuplicateChannel,
  workspacesDeleteChannel,
  workspacesOverviewChannel,
  workspacesDocumentChannel,
  workspacesElementsChannel,
] as const;
