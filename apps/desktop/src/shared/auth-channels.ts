import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

/** The authorization of a request, folder or collection: a type and the values of its fields. */
export const authConfigSchema = z.object({ type: z.string(), fields: z.record(z.string(), z.string()) });

const header = z.object({ name: z.string(), value: z.string() });

/** The Auth Type dropdown: every type with its help text and link, and whether it can be used already. */
export const authTypesChannel = defineChannel(
  'auth.types',
  z.object({}),
  z.object({
    types: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        help: z.string(),
        helpUrl: z.string(),
        available: z.boolean(),
        inheritOnly: z.boolean().optional(),
      }),
    ),
  }),
);

/** The stored authorization of an element of the tree; an element without one inherits. */
export const authGetChannel = defineChannel(
  'auth.get',
  z.object({ ownerId: z.string() }),
  z.object({ config: authConfigSchema }),
);

/** Saves the authorization of an element of the tree; a configuration that cannot be used is refused. */
export const authSetChannel = defineChannel(
  'auth.set',
  z.object({ ownerId: z.string(), workspaceId: z.string(), config: authConfigSchema }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), config: authConfigSchema }),
    z.object({ ok: z.literal(false), message: z.string() }),
  ]),
);

/**
 * What a request would use: its own configuration, or the nearest parent that does not inherit (with its name, so the
 * tab can say where to edit it), and the headers it generates for the hidden headers view.
 */
export const authEffectiveChannel = defineChannel(
  'auth.effective',
  z.object({ own: authConfigSchema, elementId: z.string().optional() }),
  z.object({
    source: z.enum(['own', 'ancestor', 'none']),
    provider: z.object({ id: z.string(), name: z.string(), kind: z.string() }).optional(),
    headers: z.array(header),
  }),
);

/**
 * Asks for a private key file (JWT Bearer, ASAP) and answers with its text, so that the window never reads the disk;
 * no text when the person cancels.
 */
export const authChooseKeyFileChannel = defineChannel(
  'auth.chooseKeyFile',
  z.object({}),
  z.object({ text: z.string().optional() }),
);

export const authChannels = [
  authTypesChannel,
  authGetChannel,
  authSetChannel,
  authEffectiveChannel,
  authChooseKeyFileChannel,
] as const;

export type AuthConfigMessage = z.infer<typeof authConfigSchema>;
