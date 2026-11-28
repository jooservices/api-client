export type ErrorKind = 'dns' | 'refused' | 'timeout' | 'tls' | 'network' | 'invalid';

/** A typed failure: the response pane shows its kind and message. */
export class ExecutionError extends Error {
  public readonly kind: ErrorKind;

  public constructor(kind: ErrorKind, message: string) {
    super(message);
    this.name = 'ExecutionError';
    this.kind = kind;
  }
}

export interface Header {
  readonly name: string;
  readonly value: string;
}

/** What an adapter needs to execute one request. */
export interface ExecutionContext {
  readonly requestId: string;
  readonly protocol: string;
  readonly method: string;
  readonly url: string;
  readonly headers: readonly Header[];
  readonly timeoutMs: number;
  /** The request body, when there is one; Content-Length and Content-Type are headers the caller supplies. */
  readonly body?: Uint8Array;
}

export type ExecutionEvent =
  | { readonly type: 'started'; readonly method: string; readonly url: string; readonly headers: readonly Header[] }
  | { readonly type: 'timing'; readonly phase: 'dns' | 'connect' | 'tls'; readonly ms: number }
  | {
      readonly type: 'headers';
      readonly statusCode: number;
      readonly statusMessage: string;
      readonly httpVersion: string;
      readonly headers: readonly Header[];
    }
  | { readonly type: 'chunk'; readonly bytes: Uint8Array }
  | { readonly type: 'completed'; readonly totalMs: number; readonly sizeBytes: number }
  | { readonly type: 'error'; readonly kind: ErrorKind; readonly message: string }
  | { readonly type: 'cancelled' };

export interface ResponseSummary {
  readonly statusCode: number;
  readonly statusMessage: string;
  readonly httpVersion: string;
  readonly headers: readonly Header[];
  readonly sizeBytes: number;
  readonly totalMs: number;
  /** The file the body was streamed to; the response is never held in memory. */
  readonly bodyFile: string;
}

export interface ExecutionResult {
  readonly requestId: string;
  readonly outcome: 'completed' | 'cancelled' | 'failed';
  readonly response?: ResponseSummary;
  readonly error?: { readonly kind: ErrorKind; readonly message: string };
}
