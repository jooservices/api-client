import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const variable = z.object({
  name: z.string(),
  initialValue: z.string(),
  currentValue: z.string(),
  enabled: z.boolean(),
  description: z.string(),
  type: z.enum(['default', 'secret']),
});

export const ENVIRONMENT_COLOR_NAMES = ['none', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'] as const;

const environment = z.object({
  id: z.string(),
  workspaceId: z.string(),
  name: z.string(),
  color: z.enum(ENVIRONMENT_COLOR_NAMES),
  protected: z.boolean(),
  variables: z.array(variable),
});

const pin = z.object({ environmentId: z.string(), isDefault: z.boolean() });

const problem = z.enum(['NAME_INVALID', 'NAME_TAKEN', 'NOT_FOUND', 'COLOR_INVALID', 'NO_SCOPE']);

/** The environments of a workspace. */
export const environmentsListChannel = defineChannel(
  'environments.list',
  z.object({ workspaceId: z.string() }),
  z.object({ environments: z.array(environment) }),
);

/** One change to the environments of a workspace; the answer carries the list as it is after the change. */
export const environmentsChangeChannel = defineChannel(
  'environments.change',
  z.discriminatedUnion('action', [
    z.object({ action: z.literal('create'), workspaceId: z.string(), name: z.string(), color: z.string().optional() }),
    z.object({ action: z.literal('rename'), id: z.string(), name: z.string() }),
    z.object({ action: z.literal('color'), id: z.string(), color: z.string() }),
    z.object({ action: z.literal('protected'), id: z.string(), value: z.boolean() }),
    z.object({ action: z.literal('duplicate'), id: z.string() }),
    z.object({ action: z.literal('remove'), id: z.string() }),
    z.object({ action: z.literal('saveVariables'), id: z.string(), variables: z.array(variable) }),
    z.object({ action: z.literal('persistAll'), id: z.string() }),
    z.object({ action: z.literal('resetAll'), id: z.string() }),
  ]),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), environments: z.array(environment), changedId: z.string().optional() }),
    z.object({ ok: z.literal(false), problem }),
  ]),
);

/** The environment pinned to a collection, if any. */
export const environmentPinChannel = defineChannel(
  'environments.pin',
  z.object({ collectionId: z.string(), environmentId: z.string().optional(), isDefault: z.boolean().optional() }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), pin: pin.optional() }),
    z.object({ ok: z.literal(false), problem }),
  ]),
);

/** The pin of the collection that a saved request or the collection itself belongs to. */
export const environmentPinOfChannel = defineChannel(
  'environments.pinOf',
  z.object({ elementId: z.string() }),
  z.object({ pin: pin.optional() }),
);

const where = z.object({ workspaceId: z.string().optional(), elementId: z.string().optional() });

/** The variables of the globals of the workspace or of the collection of a request, read and edited as a table. */
export const scopeVariablesChannel = defineChannel(
  'variables.scope',
  where.extend({
    scope: z.enum(['global', 'collection']),
    action: z.enum(['get', 'persistAll', 'resetAll']),
  }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), variables: z.array(variable) }),
    z.object({ ok: z.literal(false), problem }),
  ]),
);

export const scopeSaveChannel = defineChannel(
  'variables.saveScope',
  where.extend({ scope: z.enum(['global', 'collection']), variables: z.array(variable) }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), variables: z.array(variable) }),
    z.object({ ok: z.literal(false), problem }),
  ]),
);

export const environmentChannels = [
  environmentsListChannel,
  environmentsChangeChannel,
  environmentPinChannel,
  environmentPinOfChannel,
  scopeVariablesChannel,
  scopeSaveChannel,
] as const;
