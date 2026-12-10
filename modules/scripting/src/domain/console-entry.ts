export interface Header {
  readonly name: string;
  readonly value: string;
}

export type ConsoleLevel = 'info' | 'warn' | 'error';

/** The text of a body as far as it is kept; binary and large bodies are not shown. */
export interface BodyPreview {
  readonly text: string;
  readonly sizeBytes: number;
  /** Why the text is empty: nothing (it is complete), `binary` or `large`. */
  readonly omitted: 'none' | 'binary' | 'large';
}

export interface NetworkDetails {
  readonly localAddress?: string | undefined;
  readonly remoteAddress?: string | undefined;
  readonly tlsProtocol?: string | undefined;
  readonly cipher?: string | undefined;
  /** The client certificate that was configured for the host, by host and port. */
  readonly clientCertificate?: string | undefined;
  readonly httpVersion?: string | undefined;
}

/** One request seen by the console, with every value as it was sent and received (masking happens when it is shown). */
export interface ConsoleEntry {
  readonly id: string;
  readonly at: string;
  readonly level: ConsoleLevel;
  /** `network` for a request; `log` is the kind of the script output that arrives with the scripting story. */
  readonly kind: 'network' | 'log';
  readonly method: string;
  readonly url: string;
  readonly outcome: 'completed' | 'failed' | 'cancelled';
  readonly statusCode?: number | undefined;
  readonly statusMessage?: string | undefined;
  readonly totalMs?: number | undefined;
  readonly errorMessage?: string | undefined;
  readonly network: NetworkDetails;
  readonly requestHeaders: readonly Header[];
  readonly requestBody?: BodyPreview | undefined;
  readonly responseHeaders: readonly Header[];
  readonly responseBody?: BodyPreview | undefined;
  /** Things the user should know about this request that are not failures, e.g. a variable that has no value. */
  readonly warnings?: readonly string[] | undefined;
}

/** The level of a finished request: server errors and failures are errors, client errors and cancellations warnings. */
export function levelOf(outcome: ConsoleEntry['outcome'], statusCode: number | undefined): ConsoleLevel {
  if (outcome === 'failed') return 'error';
  if (outcome === 'cancelled') return 'warn';
  if (statusCode === undefined) return 'info';
  if (statusCode >= 500) return 'error';
  return statusCode >= 400 ? 'warn' : 'info';
}
