import {
  suggestedFileName,
  type ExecutionEvent,
  type ExecutionResult,
  type Protection,
  type SendInput,
} from '@api-client/execution';
import type { Router } from '@api-client/ipc';
import type { BodyIo } from '@api-client/requests';
import {
  executionCancelChannel,
  executionReadBodyChannel,
  executionSaveBodyChannel,
  executionSendChannel,
  type SendInputMessage,
} from '../shared/execution-channels.js';
import { CertificateFileError } from '@api-client/network';
import type { TlsResolver } from './certificate-ipc.js';
import type { ProxyResolver } from './proxy-ipc.js';
import type { CookieExchange, ExecutorClient } from './executor/client.js';
import type { ResponseBodies } from './response-bodies.js';
import type { Report, Resolved } from '@api-client/variables';
import { tryPrepareSend } from './send-body.js';

/** What the executor handlers need from the window system. */
export interface ExecutionHost extends BodyIo {
  /** Tells the renderer about progress of a request. */
  emit(requestId: string, event: ExecutionEvent): void;
  /** Asks where to save a body, suggesting a file name; undefined when the user cancels. */
  chooseSavePath(suggestedName: string): Promise<string | undefined>;
  copyFile(from: string, to: string): Promise<void>;
  /** Asks for files to attach; an empty list when the user cancels. */
  chooseFiles(multiple: boolean): Promise<string[]>;
  /** Asks for a folder (the working directory); undefined when the user cancels. */
  chooseDirectory(): Promise<string | undefined>;
  /** Writes a stored response body to a new temporary file and returns its path. */
  writeBodyFile(bytes: Uint8Array): Promise<string>;
}

/** Called with every finished send, so that it can be recorded in the history; it must not fail the send. */
export type SendObserver = (message: SendInputMessage, result: ExecutionResult) => Promise<void>;

/** What resolving the variables of a send found out, and the message as it was after the values were put in. */
export interface SendNotes {
  readonly resolved: SendInputMessage;
  readonly report: Report;
}

/** A send observer that also gets the input as it was sent (with the bytes of the body and every header). */
export type InputSendObserver = (
  message: SendInputMessage,
  result: ExecutionResult,
  input: SendInput,
  notes: SendNotes,
) => Promise<void>;

/** Puts the values of the variables into a message of the window. */
export type MessageResolver = (message: SendInputMessage) => Resolved<SendInputMessage>;

/** What the pipeline must know about the protection of the environment a message is sent in; none when not protected. */
export type ProtectionResolver = (message: SendInputMessage) => Protection | undefined;

/** The cookie jar of a send; none when cookies are off for it. */
export type CookieResolver = (message: SendInputMessage) => CookieExchange | undefined;

const NOT_PROTECTED: ProtectionResolver = () => undefined;

/** Puts the authorization a send will use into the message: its own, or the one inherited from a parent. */
export type AuthResolver = (message: SendInputMessage) => SendInputMessage;

const NO_AUTH: AuthResolver = (message) => message;

const NO_COOKIES: CookieResolver = () => undefined;

const NO_TLS: TlsResolver = () => Promise.resolve(undefined);

const NO_PROXY: ProxyResolver = () => Promise.resolve(undefined);

const NO_VARIABLES: MessageResolver = (message) => ({ value: message, report: { undefinedNames: [], cycles: [] } });

/** The certificates of a send, or the sentence that says which file could not be used. */
async function loadTls(
  resolve: TlsResolver,
): Promise<{ readonly material: Awaited<ReturnType<TlsResolver>> } | { readonly failure: string }> {
  try {
    return { material: await resolve() };
  } catch (error) {
    if (error instanceof CertificateFileError) return { failure: error.message };
    throw error;
  }
}

/** Registers send, cancel and save-body behind the router; bodies stay in the temp folder until they are saved. */
export function registerExecution(
  router: Router,
  executor: ExecutorClient,
  host: ExecutionHost,
  bodies: ResponseBodies,
  observe: InputSendObserver,
  resolveVariables: MessageResolver = NO_VARIABLES,
  protect: ProtectionResolver = NOT_PROTECTED,
  authorize: AuthResolver = NO_AUTH,
  bodyIo: BodyIo = host,
  cookies: CookieResolver = NO_COOKIES,
  tlsMaterial: TlsResolver = NO_TLS,
  proxyPolicy: ProxyResolver = NO_PROXY,
): void {
  router.register(executionSendChannel, async (message) => {
    const { value: resolved, report } = resolveVariables(authorize(message));
    const prepared = await tryPrepareSend(resolved, bodyIo);
    if ('failure' in prepared) {
      const failed = { kind: 'invalid' as const, message: prepared.failure };
      host.emit(message.requestId, { type: 'error', ...failed });
      return { requestId: message.requestId, outcome: 'failed' as const, error: failed };
    }
    const tls = await loadTls(tlsMaterial);
    if ('failure' in tls) {
      const failed = { kind: 'invalid' as const, message: tls.failure };
      host.emit(message.requestId, { type: 'error', ...failed });
      return { requestId: message.requestId, outcome: 'failed' as const, error: failed };
    }
    const protection = protect(message);
    const input = protection === undefined ? prepared.input : { ...prepared.input, protection };
    const result = await executor.send(
      input,
      (event) => {
        host.emit(input.requestId, event);
      },
      cookies(message),
      tls.material,
      await proxyPolicy(input.url),
    );
    await observe(message, result, input, { resolved, report });
    if (result.response === undefined) return result as Omit<ExecutionResult, 'response'>;
    const contentType = result.response.headers.find((header) => header.name.toLowerCase() === 'content-type');
    bodies.set(result.requestId, {
      file: result.response.bodyFile,
      sizeBytes: result.response.sizeBytes,
      suggestedName: suggestedFileName(contentType?.value),
    });
    return { ...result, response: { ...result.response, headers: [...result.response.headers] } };
  });
  router.register(executionCancelChannel, ({ requestId }) =>
    Promise.resolve({ cancelled: executor.cancel(requestId) }),
  );
  router.register(executionSaveBodyChannel, async ({ requestId }) => {
    const body = bodies.get(requestId);
    if (body === undefined) return { saved: false };
    const from = body.file;
    const to = await host.chooseSavePath(body.suggestedName);
    if (to === undefined) return { saved: false };
    await host.copyFile(from, to);
    return { saved: true };
  });
  router.register(executionReadBodyChannel, async ({ requestId, maxBytes }) => {
    const body = bodies.get(requestId);
    if (body === undefined) return { status: 'missing' as const };
    if (body.sizeBytes > maxBytes) return { status: 'tooLarge' as const, sizeBytes: body.sizeBytes };
    return { status: 'ok' as const, bytes: await host.readFile(body.file) };
  });
}
