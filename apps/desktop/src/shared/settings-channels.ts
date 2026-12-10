import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const value = z.union([z.boolean(), z.number(), z.string()]);

const kind = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('boolean') }),
  z.object({ kind: z.literal('choice'), options: z.array(z.string()) }),
  z.object({ kind: z.literal('integer'), min: z.number(), max: z.number() }),
  z.object({ kind: z.literal('text'), maxLength: z.number() }),
]);

const tab = z.enum(['general', 'themes', 'certificates', 'proxy', 'update', 'shortcuts', 'state']);

const definition = z.object({ key: z.string(), tab, section: z.string(), kind, default: value });

const values = z.record(z.string(), value);

const nothing = z.object({});

/** Every option with its definition (so the window can draw the right control) and its value in the open session. */
export const settingsGetChannel = defineChannel(
  'settings.get',
  nothing,
  z.object({ definitions: z.array(definition), values }),
);

/** Changes one option; a refused value is reported with the reason and nothing is stored. */
export const settingsUpdateChannel = defineChannel(
  'settings.update',
  z.object({ key: z.string(), value }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), values }),
    z.object({ ok: z.literal(false), problem: z.string() }),
  ]),
);

/** "Reset to defaults" of one tab. */
export const settingsResetChannel = defineChannel('settings.reset', z.object({ tab }), z.object({ values }));

const notice = z.object({ name: z.string(), version: z.string(), licence: z.string() });

/** What the Data, Update and About tabs show: the database location, the logs folder, the build and the notices. */
export const settingsAboutChannel = defineChannel(
  'settings.about',
  nothing,
  z.object({
    build: z.string(),
    databasePath: z.string(),
    logsFolder: z.string(),
    notices: z.array(notice),
  }),
);

/** Opens the logs folder in the file manager of the operating system. */
export const settingsOpenLogsChannel = defineChannel('settings.openLogs', nothing, z.object({ opened: z.boolean() }));

export const settingsChannels = [
  settingsGetChannel,
  settingsUpdateChannel,
  settingsResetChannel,
  settingsAboutChannel,
  settingsOpenLogsChannel,
] as const;
