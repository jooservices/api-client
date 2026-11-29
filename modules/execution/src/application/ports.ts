import type { ExecutionContext, ExecutionEvent, ExecutionResult } from '../domain/index.js';

/** One protocol: executes a request and reports what happens as events; it stops when the signal aborts. */
export interface ProtocolAdapter {
  readonly protocol: string;
  execute(context: ExecutionContext, signal: AbortSignal): AsyncIterable<ExecutionEvent>;
}

/** Where a response body goes while it arrives. */
export interface BodySink {
  write(chunk: Uint8Array): Promise<void>;
  /** Completes the body and returns the file it is in. */
  finish(): Promise<string>;
  /** Drops what was written (the request failed or was cancelled). */
  discard(): Promise<void>;
}

export interface BodySinks {
  open(requestId: string): BodySink;
}

/** The cookies of the application: the adapter sends the ones that match a URL and stores the ones a response sets. */
export interface CookieJar {
  /** The value of the Cookie header for the URL, or undefined when no stored cookie matches. */
  cookieHeader(url: URL): string | undefined;
  /** Stores the Set-Cookie header values of a response that came from the URL. */
  store(url: URL, setCookies: readonly string[]): void;
}

/** History and the console read results from here (P01-S09, P01-S10). */
export interface ResultRecorder {
  record(result: ExecutionResult): void;
}
