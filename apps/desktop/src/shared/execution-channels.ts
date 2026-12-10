import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { authConfigSchema } from './auth-channels.js';
import { bodySchema } from './body-schema.js';

const header = z.object({ name: z.string(), value: z.string() });
const kind = z.enum(['dns', 'refused', 'timeout', 'tls', 'proxy', 'network', 'invalid', 'protected']);

/** How the HTTP adapter sends the request: version, redirects, parser, cookies and TLS handshake. */
const httpOptions = z.object({
  httpVersion: z.enum(['auto', 'http1', 'http2']),
  followRedirects: z.boolean(),
  followOriginalMethod: z.boolean(),
  followAuthorization: z.boolean(),
  removeReferer: z.boolean(),
  strictParser: z.boolean(),
  useCookieJar: z.boolean(),
  serverCipherOrder: z.boolean(),
  maxRedirects: z.number().int().min(0).max(100),
  disabledTlsProtocols: z.array(z.enum(['TLSv1', 'TLSv1.1', 'TLSv1.2', 'TLSv1.3'])).readonly(),
  cipherSuites: z.array(z.string().regex(/^[A-Za-z0-9_-]+$/)).readonly(),
});

export const sendInput = z.object({
  requestId: z.string().min(1),
  method: z.string(),
  url: z.string(),
  headers: z.array(header),
  timeoutMs: z.number().int().nonnegative().optional(),
  /** The body of the request; its bytes, Content-Type and Content-Length are made by the main process. */
  body: bodySchema.optional(),
  /** Whether the main process adds the Content-Type and the Content-Length of the body (the user did not set them). */
  generated: z.object({ contentType: z.boolean(), contentLength: z.boolean() }).optional(),
  verifyTls: z.boolean().optional(),
  http: httpOptions.optional(),
  /** The workspace the request was sent from; the history entry is kept in it. */
  workspaceId: z.string().optional(),
  /** The saved request this was sent from: its collection supplies the collection variables. */
  elementId: z.string().optional(),
  /** The environment the selector shows; the one pinned to the request's collection takes its place. */
  environmentId: z.string().optional(),
  /** Who sends: a person (the default) or a script; a script cannot confirm a write in a protected environment. */
  origin: z.enum(['user', 'script']).optional(),
  /** The person confirmed this send in the protection dialog. */
  protectionConfirmed: z.boolean().optional(),
  /** What "do not ask again today" is remembered for: the saved request, or the tab of a request that is not saved. */
  protectionKey: z.string().optional(),
  /** The request is labelled "writes data", whatever its method says. */
  writesData: z.boolean().optional(),
  /** The authorization of the request itself (it may inherit); the main process resolves what the send uses. */
  auth: authConfigSchema.optional(),
});

const network = z.object({
  localAddress: z.string().optional(),
  remoteAddress: z.string().optional(),
  tlsProtocol: z.string().optional(),
  cipher: z.string().optional(),
  clientCertificate: z.string().optional(),
  certificate: z
    .object({
      subject: z.string(),
      issuer: z.string(),
      validFrom: z.string(),
      validTo: z.string(),
      fingerprint: z.string(),
    })
    .optional(),
});

const timings = z.object({
  dnsMs: z.number().optional(),
  connectMs: z.number().optional(),
  tlsMs: z.number().optional(),
  firstByteMs: z.number().optional(),
});

/** The outcome of a send; a history entry that is opened again has the same shape. */
export const resultSchema = z.object({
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
      timings,
      network: network.optional(),
    })
    .optional(),
  error: z.object({ kind, message: z.string(), code: z.string().optional() }).optional(),
});

/** Sends a request; the reply comes when the response is complete, failed or cancelled. */
export const executionSendChannel = defineChannel('execution.send', sendInput, resultSchema);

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

/**
 * Asks the user for files (a file part of a form, a binary body); an empty list when the dialog is cancelled. A path
 * inside the working directory comes back relative to it, any other as an absolute path. With `embed` the files are
 * copied into the database and come back as references to the embedded copies.
 */
export const filesChooseChannel = defineChannel(
  'files.choose',
  z.object({ multiple: z.boolean(), embed: z.boolean().optional() }),
  z.object({ paths: z.array(z.string()) }),
);

/**
 * Reads the body of a finished request for the viewer. A body larger than `maxBytes` is not read: the viewer then
 * offers to raise the limit for this request, to save the body to a file, or to leave it.
 */
export const executionReadBodyChannel = defineChannel(
  'execution.readBody',
  z.object({ requestId: z.string(), maxBytes: z.number().int().positive() }),
  z.discriminatedUnion('status', [
    z.object({ status: z.literal('ok'), bytes: z.custom<Uint8Array>((value) => value instanceof Uint8Array) }),
    z.object({ status: z.literal('tooLarge'), sizeBytes: z.number() }),
    z.object({ status: z.literal('missing') }),
  ]),
);

/** Asks whether sending would need the person's confirmation: a write in a protected environment. */
export const executionProtectionCheckChannel = defineChannel(
  'execution.protectionCheck',
  z.object({
    method: z.string(),
    writesData: z.boolean().optional(),
    protectionKey: z.string(),
    workspaceId: z.string().optional(),
    elementId: z.string().optional(),
    environmentId: z.string().optional(),
  }),
  z.object({ ask: z.boolean(), environmentName: z.string().optional() }),
);

/** "Do not ask again for this request today": the question is skipped until midnight. */
export const executionProtectionSkipChannel = defineChannel(
  'execution.protectionSkip',
  z.object({ protectionKey: z.string() }),
  z.object({}),
);

export const executionChannels = [
  executionSendChannel,
  executionCancelChannel,
  executionSaveBodyChannel,
  filesChooseChannel,
  executionReadBodyChannel,
  executionProtectionCheckChannel,
  executionProtectionSkipChannel,
] as const;

/** Pushed to the renderer while a request runs (started, timing, headers, completed, error, cancelled). */
export const EXECUTION_EVENT = 'execution.event';

export type SendInputMessage = z.infer<typeof sendInput>;
export type ExecutionResultMessage = z.infer<typeof resultSchema>;
export type ReadBodyReply = z.infer<(typeof executionReadBodyChannel)['response']>;
