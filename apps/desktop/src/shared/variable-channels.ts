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

export const variableChannels = [variablesCheckChannel, variablesScopesChannel, variablesCreateChannel] as const;
