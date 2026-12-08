import { createClient, type Invoke } from '@api-client/ipc';
import type { z } from 'zod';
import {
  executionCancelChannel,
  executionProtectionCheckChannel,
  executionProtectionSkipChannel,
  executionReadBodyChannel,
  executionSaveBodyChannel,
  executionSendChannel,
  filesChooseChannel,
  type ExecutionResultMessage,
  type ReadBodyReply,
  type SendInputMessage,
} from '../../../shared/execution-channels.js';

/** A progress event of a request, as far as the window shows it. */
export interface ProgressEvent {
  readonly type: string;
  readonly statusCode?: number;
  readonly statusMessage?: string;
}

/** What the window asks before it sends: is the request a write in a protected environment. */
type ProtectionQuestion = z.infer<(typeof executionProtectionCheckChannel)['request']>;
type ProtectionAnswer = z.infer<(typeof executionProtectionCheckChannel)['response']>;

/** Sending, cancelling and saving, as plain functions. */
export interface ExecutionApi {
  send(input: SendInputMessage): Promise<ExecutionResultMessage>;
  cancel(requestId: string): Promise<boolean>;
  /** Asks the main process to store the body of a finished request where the user chooses. */
  saveBody(requestId: string): Promise<boolean>;
  /** Asks the user for files; an empty list when the dialog is cancelled. */
  chooseFiles(multiple: boolean): Promise<string[]>;
  /** Asks for files and copies them into the database; resolves to references to the embedded copies. */
  embedFiles(multiple: boolean): Promise<string[]>;
  /** Reads the body of a finished request; a body larger than `maxBytes` is reported, not read. */
  readBody(requestId: string, maxBytes: number): Promise<ReadBodyReply>;
  /** Asks whether a send needs the person's confirmation; a window without the question never asks. */
  checkProtection?(question: ProtectionQuestion): Promise<ProtectionAnswer>;
  /** Remembers "do not ask again today" for a request. */
  skipProtectionToday?(protectionKey: string): Promise<void>;
  /** Progress events of requests; returns the function that stops listening. */
  onProgress(listener: (requestId: string, event: ProgressEvent) => void): () => void;
}

export interface ExecutionBridge {
  readonly invoke: Invoke;
  readonly onExecutionEvent?: (listener: (message: unknown) => void) => () => void;
}

export function createExecutionApi(bridge: ExecutionBridge): ExecutionApi {
  const call = createClient(bridge.invoke);
  return {
    send: (input) => call(executionSendChannel, input),
    cancel: async (requestId) => (await call(executionCancelChannel, { requestId })).cancelled,
    saveBody: async (requestId) => (await call(executionSaveBodyChannel, { requestId })).saved,
    chooseFiles: async (multiple) => (await call(filesChooseChannel, { multiple })).paths,
    embedFiles: async (multiple) => (await call(filesChooseChannel, { multiple, embed: true })).paths,
    readBody: (requestId, maxBytes) => call(executionReadBodyChannel, { requestId, maxBytes }),
    checkProtection: (question) => call(executionProtectionCheckChannel, question),
    skipProtectionToday: async (protectionKey) => {
      await call(executionProtectionSkipChannel, { protectionKey });
    },
    onProgress: (listener) =>
      bridge.onExecutionEvent?.((message) => {
        const { requestId, event } = message as { requestId: string; event: ProgressEvent };
        listener(requestId, event);
      }) ?? (() => undefined),
  };
}
