import type { ExecutionEvent, ExecutionResult, SendInput } from '@api-client/execution';

/** From the main process to the executor. */
export type ToExecutor =
  { readonly type: 'send'; readonly input: SendInput } | { readonly type: 'cancel'; readonly requestId: string };

/** From the executor to the main process. */
export type FromExecutor =
  | { readonly type: 'event'; readonly requestId: string; readonly event: ExecutionEvent }
  | { readonly type: 'result'; readonly result: ExecutionResult };

/** The part of a utility process (or its parent port) that the executor code uses. */
export interface MessagePort {
  postMessage(message: unknown): void;
  on(event: 'message', listener: (message: { readonly data: unknown }) => void): void;
}
