import type { Protection } from './protection.js';
import type { RequestAgent } from './request-agent.js';

export type ErrorKind = 'dns' | 'refused' | 'timeout' | 'tls' | 'proxy' | 'network' | 'invalid' | 'protected';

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

/** What the connection looked like: addresses and, for HTTPS, the TLS session and the server certificate. */
export interface NetworkInfo {
  readonly localAddress?: string;
  readonly remoteAddress?: string;
  readonly tlsProtocol?: string;
  readonly cipher?: string;
  /** The client certificate that was configured for the URL, by host and port; absent when none was. */
  readonly clientCertificate?: string;
  readonly certificate?: {
    readonly subject: string;
    readonly issuer: string;
    readonly validFrom: string;
    readonly validTo: string;
    readonly fingerprint: string;
  };
}

/** Milliseconds from the start of the request to the end of each phase (cumulative); a phase that did not happen is absent. */
export interface Timings {
  readonly dnsMs?: number;
  readonly connectMs?: number;
  readonly tlsMs?: number;
  readonly firstByteMs?: number;
}

export type TlsProtocolName = 'TLSv1' | 'TLSv1.1' | 'TLSv1.2' | 'TLSv1.3';

/** How the HTTP adapter sends one request: version, redirects, parser, cookies and TLS handshake (BR FR-REQ-06). */
export interface HttpOptions {
  readonly httpVersion: 'auto' | 'http1' | 'http2';
  readonly followRedirects: boolean;
  /** Redirect with the original method instead of GET. */
  readonly followOriginalMethod: boolean;
  /** Keep the Authorization header when a redirect goes to another host. */
  readonly followAuthorization: boolean;
  readonly removeReferer: boolean;
  readonly strictParser: boolean;
  readonly useCookieJar: boolean;
  readonly serverCipherOrder: boolean;
  readonly maxRedirects: number;
  readonly disabledTlsProtocols: readonly TlsProtocolName[];
  readonly cipherSuites: readonly string[];
}

/** What a request does when it says nothing: negotiate the version, follow up to 10 redirects, use the cookie jar. */
export const DEFAULT_HTTP_OPTIONS: HttpOptions = {
  httpVersion: 'auto',
  followRedirects: true,
  followOriginalMethod: false,
  followAuthorization: false,
  removeReferer: false,
  strictParser: true,
  useCookieJar: true,
  serverCipherOrder: false,
  maxRedirects: 10,
  disabledTlsProtocols: [],
  cipherSuites: [],
};

/**
 * The authorization a send carries: a type and its fields, after the variables were put in. The "authorize" stage
 * turns it into headers and removes it, so a secret never reaches an adapter or an event.
 */
export interface AuthInput {
  readonly type: string;
  readonly fields: Readonly<Record<string, string>>;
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
  /** False turns certificate verification off for this request only. */
  readonly verifyTls?: boolean;
  /** Redirects, cookies, version and TLS handshake; missing options take `DEFAULT_HTTP_OPTIONS`. */
  readonly http?: Partial<HttpOptions>;
  /** Set when the request is sent in a protected environment; the protection stage decides on it. */
  readonly protection?: Protection;
  /** The authorization to apply; present between the snapshot and the "authorize" stage only. */
  readonly auth?: AuthInput;
  /** Where the request is sent from; the snapshot names one (the desktop agent by default). */
  readonly agent?: RequestAgent;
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
      readonly firstByteMs?: number;
      readonly network?: NetworkInfo;
    }
  | { readonly type: 'chunk'; readonly bytes: Uint8Array }
  | { readonly type: 'completed'; readonly totalMs: number; readonly sizeBytes: number }
  | { readonly type: 'error'; readonly kind: ErrorKind; readonly message: string; readonly code?: string | undefined }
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
  readonly timings: Timings;
  readonly network?: NetworkInfo;
}

export interface ExecutionResult {
  readonly requestId: string;
  readonly outcome: 'completed' | 'cancelled' | 'failed';
  readonly response?: ResponseSummary;
  readonly error?: { readonly kind: ErrorKind; readonly message: string; readonly code?: string | undefined };
}
