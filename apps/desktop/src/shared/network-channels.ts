import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const presetHeader = z.object({ key: z.string(), value: z.string() });
const preset = z.object({ id: z.string(), name: z.string(), headers: z.array(presetHeader) });

const problem = z.enum(['NAME_EMPTY', 'NAME_TOO_LONG', 'NAME_TAKEN', 'NO_HEADERS', 'HEADER_NAME_INVALID', 'NOT_FOUND']);

const outcome = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), preset }),
  z.object({ ok: z.literal(false), problem }),
]);

/** The header presets of the current profile (a guest's presets last for the session). */
export const presetsListChannel = defineChannel(
  'network.presets.list',
  z.object({}),
  z.object({ presets: z.array(preset) }),
);

/** Creates a preset, or updates the one with the given id. */
export const presetsSaveChannel = defineChannel(
  'network.presets.save',
  z.object({ id: z.string().optional(), name: z.string(), headers: z.array(presetHeader) }),
  outcome,
);

export const presetsDeleteChannel = defineChannel(
  'network.presets.delete',
  z.object({ id: z.string() }),
  z.object({ removed: z.boolean() }),
);

export const networkChannels = [presetsListChannel, presetsSaveChannel, presetsDeleteChannel] as const;
