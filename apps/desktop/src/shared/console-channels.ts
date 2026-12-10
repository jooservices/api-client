import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const header = z.object({ name: z.string(), value: z.string() });

const body = z.object({ text: z.string(), sizeBytes: z.number(), omitted: z.enum(['none', 'binary', 'large']) });

const entry = z.object({
  id: z.string(),
  at: z.string(),
  level: z.enum(['info', 'warn', 'error']),
  kind: z.enum(['network', 'log']),
  method: z.string(),
  url: z.string(),
  outcome: z.enum(['completed', 'failed', 'cancelled']),
  statusCode: z.number().optional(),
  statusMessage: z.string().optional(),
  totalMs: z.number().optional(),
  errorMessage: z.string().optional(),
  network: z.object({
    localAddress: z.string().optional(),
    remoteAddress: z.string().optional(),
    tlsProtocol: z.string().optional(),
    cipher: z.string().optional(),
    clientCertificate: z.string().optional(),
    httpVersion: z.string().optional(),
  }),
  requestHeaders: z.array(header).readonly(),
  requestBody: body.optional(),
  responseHeaders: z.array(header).readonly(),
  responseBody: body.optional(),
  warnings: z.array(z.string()).readonly().optional(),
});

/** An entry of the console as it is shown: masked unless the user asked for the raw values. */
const consoleViewSchema = z.object({ entry, rawRequest: z.string(), masked: z.boolean() });

export type ConsoleViewMessage = z.infer<typeof consoleViewSchema>;

/** The requests of this run, oldest first, with secrets masked, and how many old ones were dropped. */
export const consoleListChannel = defineChannel(
  'console.list',
  z.object({}),
  z.object({ views: z.array(consoleViewSchema).readonly(), dropped: z.number() }),
);

/** One entry with the real values; the window asks for it only after the user accepted the warning. */
export const consoleRawChannel = defineChannel(
  'console.raw',
  z.object({ id: z.string() }),
  z.object({ view: consoleViewSchema.optional() }),
);

export const consoleClearChannel = defineChannel('console.clear', z.object({}), z.object({}));

export const consoleChannels = [consoleListChannel, consoleRawChannel, consoleClearChannel] as const;
