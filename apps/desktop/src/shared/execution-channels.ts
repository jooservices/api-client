import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { bodySchema } from './body-schema.js';

const header = z.object({ name: z.string(), value: z.string() });
const kind = z.enum(['dns', 'refused', 'timeout', 'tls', 'network', 'invalid']);

const sendInput = z.object({
  requestId: z.string().min(1),
  method: z.string(),
  url: z.string(),
  headers: z.array(header),
  timeoutMs: z.number().int().nonnegative().optional(),
  /** The body of the request; its bytes, Content-Type and Content-Length are made by the main process. */
  body: bodySchema.optional(),
  /** Whether the main process adds the Content-Type and the Content-Length of the body (the user did not set them). */
  generated: z.object({ contentType: z.boolean(), contentLength: z.boolean() }).optional(),
});

const result = z.object({
  requestId: z.string(),
  outcome: z.enum(['completed', 'cancelled', 'failed']),
  response: z
    .object({
      statusCode: z.number(),
      statusMessage: z.string(),
      httpVersion: z.string(),
      headers: z.array(header),
      sizeBytes: z.number(),
      totalMs: z.number(),
      bodyFile: z.string(),
    })
    .optional(),
  error: z.object({ kind, message: z.string() }).optional(),
});

/** Sends a request; the reply comes when the response is complete, failed or cancelled. */
export const executionSendChannel = defineChannel('execution.send', sendInput, result);

/** Cancels a request in flight. */
export const executionCancelChannel = defineChannel(
  'execution.cancel',
  z.object({ requestId: z.string() }),
  z.object({ cancelled: z.boolean() }),
);

/** Asks where to save the body of a finished request and stores it there ("Send and Download"). */
export const executionSaveBodyChannel = defineChannel(
  'execution.saveBody',
  z.object({ requestId: z.string() }),
  z.object({ saved: z.boolean() }),
);

/** Asks the user for files (a file part of a form, a binary body); an empty list when the dialog is cancelled. */
export const filesChooseChannel = defineChannel(
  'files.choose',
  z.object({ multiple: z.boolean() }),
  z.object({ paths: z.array(z.string()) }),
);

export const executionChannels = [
  executionSendChannel,
  executionCancelChannel,
  executionSaveBodyChannel,
  filesChooseChannel,
] as const;

/** Pushed to the renderer while a request runs (started, timing, headers, completed, error, cancelled). */
export const EXECUTION_EVENT = 'execution.event';

export type SendInputMessage = z.infer<typeof sendInput>;
export type ExecutionResultMessage = z.infer<typeof result>;
