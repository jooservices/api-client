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

/** The certificate material a TLS handshake to one URL uses; what is not set is left to Node's defaults. */
export interface TlsMaterialForUrl {
  /** Authorities to trust in addition to the ones of the system. */
  readonly ca?: readonly string[];
  readonly cert?: string;
  readonly key?: string;
  readonly pfx?: Uint8Array;
  readonly passphrase?: string;
  /** How the client certificate that was chosen is named in the Console and the response. */
  readonly certificateLabel?: string;
}

/** The CA and client certificates of the application, asked for every URL a request goes to (a redirect may change it). */
export interface TlsProvider {
  forUrl(url: URL): TlsMaterialForUrl;
}

/** The proxy one hop goes through; credentials are only held for the send and never shown or logged. */
export interface ProxyTarget {
  readonly type: 'http' | 'socks4' | 'socks5';
  readonly host: string;
  readonly port: number;
  readonly username?: string;
  readonly password?: string;
}

/** The proxy policy of the application, asked for every URL a request goes to; no proxy means a direct connection. */
export interface ProxyProvider {
  forUrl(url: URL): ProxyTarget | undefined;
}

/** History and the console read results from here (P01-S09, P01-S10). */
export interface ResultRecorder {
  record(result: ExecutionResult): void;
}
