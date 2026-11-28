import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const header = z.object({ name: z.string(), value: z.string() });
const kind = z.enum(['dns', 'refused', 'timeout', 'tls', 'network', 'invalid']);

export const sendInput = z.object({
  requestId: z.string().min(1),
  method: z.string(),
  url: z.string(),
  headers: z.array(header),
  timeoutMs: z.number().int().nonnegative().optional(),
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

export const executionChannels = [executionSendChannel, executionCancelChannel, executionSaveBodyChannel] as const;

/** Pushed to the renderer while a request runs (started, timing, headers, completed, error, cancelled). */
export const EXECUTION_EVENT = 'execution.event';

export type SendInputMessage = z.infer<typeof sendInput>;
export type ExecutionResultMessage = z.infer<typeof result>;
