import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const nothing = z.object({});

const embeddedFile = z.object({ id: z.string(), name: z.string(), size: z.number(), createdAt: z.string() });

const files = z.object({ files: z.array(embeddedFile) });

/** The folder the working directory is when the setting is empty: the default of the operating system. */
export const filesDefaultsChannel = defineChannel(
  'files.defaults',
  nothing,
  z.object({ workingDirectory: z.string() }),
);

/** Asks for a folder to be the working directory; no path when the user cancels. */
export const filesChooseDirectoryChannel = defineChannel(
  'files.chooseDirectory',
  nothing,
  z.object({ path: z.string().optional() }),
);

/** The embedded files (test data files) of the open session. */
export const filesListEmbeddedChannel = defineChannel('files.listEmbedded', nothing, files);

/** A new name for an embedded file; a refused name is reported with the reason. */
export const filesRenameEmbeddedChannel = defineChannel(
  'files.renameEmbedded',
  z.object({ id: z.string(), name: z.string() }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), files: z.array(embeddedFile) }),
    z.object({ ok: z.literal(false), problem: z.string() }),
  ]),
);

/** Deletes an embedded file; requests that referenced it fail to send with a clear message. */
export const filesRemoveEmbeddedChannel = defineChannel('files.removeEmbedded', z.object({ id: z.string() }), files);

export const fileChannels = [
  filesDefaultsChannel,
  filesChooseDirectoryChannel,
  filesListEmbeddedChannel,
  filesRenameEmbeddedChannel,
  filesRemoveEmbeddedChannel,
] as const;

export type EmbeddedFileMessage = z.infer<typeof embeddedFile>;
