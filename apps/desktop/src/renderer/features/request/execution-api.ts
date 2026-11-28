import { createClient, type Invoke } from '@api-client/ipc';
import {
  executionCancelChannel,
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

/** Sending, cancelling and saving, as plain functions. */
export interface ExecutionApi {
  send(input: SendInputMessage): Promise<ExecutionResultMessage>;
  cancel(requestId: string): Promise<boolean>;
  /** Asks the main process to store the body of a finished request where the user chooses. */
  saveBody(requestId: string): Promise<boolean>;
  /** Asks the user for files; an empty list when the dialog is cancelled. */
  chooseFiles(multiple: boolean): Promise<string[]>;
  /** Reads the body of a finished request; a body larger than `maxBytes` is reported, not read. */
  readBody(requestId: string, maxBytes: number): Promise<ReadBodyReply>;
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
    readBody: (requestId, maxBytes) => call(executionReadBodyChannel, { requestId, maxBytes }),
    onProgress: (listener) =>
      bridge.onExecutionEvent?.((message) => {
        const { requestId, event } = message as { requestId: string; event: ProgressEvent };
        listener(requestId, event);
      }) ?? (() => undefined),
  };
}
