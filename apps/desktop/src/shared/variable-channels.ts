import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

/** What identifies the scopes of a request: its workspace and the saved request it belongs to (if it is saved). */
const where = z.object({
  workspaceId: z.string().optional(),
  elementId: z.string().optional(),
  environmentId: z.string().optional(),
});

const variable = z.object({
  name: z.string(),
  initialValue: z.string(),
  currentValue: z.string(),
  enabled: z.boolean(),
  description: z.string(),
  type: z.enum(['default', 'secret']),
});

/** The scopes a variable can be created in from the window: the globals of the workspace or the request's collection. */
const scopeKind = z.enum(['global', 'collection']);

const problem = z.enum(['NAME_INVALID', 'NAME_TAKEN', 'NO_SCOPE']);

/** Which of the `{{names}}` in the given texts no scope defines (dynamic variables are not reported). */
export const variablesCheckChannel = defineChannel(
  'variables.check',
  where.extend({ texts: z.array(z.string()) }),
  z.object({ undefinedNames: z.array(z.string()) }),
);

/** The scopes that exist for a request, so the window can offer where a variable can be created. */
export const variablesScopesChannel = defineChannel(
  'variables.scopes',
  where,
  z.object({ global: z.boolean(), collection: z.boolean() }),
);

/** Creates a variable in a scope, with the same initial and current value. */
export const variablesCreateChannel = defineChannel(
  'variables.create',
  where.extend({ scope: scopeKind, name: z.string(), value: z.string() }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), variable }),
    z.object({ ok: z.literal(false), problem }),
  ]),
);

const scopeName = z.enum(['local', 'data', 'environment', 'collection', 'global']);

/** The winning value of a name, for highlighting, hover cards and the "Variables in request" list. */
const info = z.object({
  name: z.string(),
  scope: z.union([scopeName, z.literal('dynamic')]).optional(),
  state: z.enum(['resolved', 'empty', 'undefined']),
  value: z.string(),
  secret: z.boolean(),
});

/** Every variable of every scope that applies to a request, the winning value of each name, and the dynamic names. */
export const variablesOverviewChannel = defineChannel(
  'variables.overview',
  where,
  z.object({
    effective: z.array(info),
    scopes: z.array(z.object({ scope: scopeName, variables: z.array(variable) })),
    dynamic: z.array(z.object({ name: z.string(), description: z.string() })),
  }),
);

const setValueProblem = z.enum(['UNKNOWN']);

/** Changes the current value of the variable that wins for the name; the initial value is kept. */
export const variablesSetValueChannel = defineChannel(
  'variables.setValue',
  where.extend({ name: z.string(), value: z.string() }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true) }),
    z.object({ ok: z.literal(false), problem: setValueProblem }),
  ]),
);

export const variableChannels = [
  variablesCheckChannel,
  variablesScopesChannel,
  variablesCreateChannel,
  variablesOverviewChannel,
  variablesSetValueChannel,
] as const;
