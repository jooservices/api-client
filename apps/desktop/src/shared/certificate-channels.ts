import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

/** A client certificate as the window shows it: the passphrase never leaves the main process. */
const certificate = z.object({
  id: z.string(),
  host: z.string(),
  port: z.number().optional(),
  crtPath: z.string().optional(),
  keyPath: z.string().optional(),
  pfxPath: z.string().optional(),
  hasPassphrase: z.boolean(),
});

const problem = z.enum(['HOST_INVALID', 'PORT_INVALID', 'FILES_REQUIRED', 'FILES_CONFLICT', 'DUPLICATE']);

/** The client certificates of the open session. */
export const certificatesListChannel = defineChannel(
  'certificates.list',
  z.object({}),
  z.object({ certificates: z.array(certificate) }),
);

/**
 * Adds a client certificate, or replaces the one `id` names. On an edit a passphrase that is left out keeps the stored
 * one and an empty one removes it.
 */
export const certificatesSaveChannel = defineChannel(
  'certificates.save',
  z.object({
    id: z.string().optional(),
    host: z.string(),
    port: z.number().optional(),
    crtPath: z.string().optional(),
    keyPath: z.string().optional(),
    pfxPath: z.string().optional(),
    passphrase: z.string().optional(),
  }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), certificate }),
    z.object({ ok: z.literal(false), problem }),
  ]),
);

export const certificatesRemoveChannel = defineChannel(
  'certificates.remove',
  z.object({ id: z.string() }),
  z.object({ removed: z.boolean() }),
);

/** Asks for one file (a certificate, a key or a PFX); no path when the user cancels. */
export const certificatesChooseFileChannel = defineChannel(
  'certificates.chooseFile',
  z.object({}),
  z.object({ path: z.string().optional() }),
);

export const certificateChannels = [
  certificatesListChannel,
  certificatesSaveChannel,
  certificatesRemoveChannel,
  certificatesChooseFileChannel,
] as const;

export type CertificateEntry = z.infer<typeof certificate>;
