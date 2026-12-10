import type { HeaderLike } from './format.js';
import { headerValue } from './format.js';

export type StatusClass = 'info' | 'success' | 'redirect' | 'client-error' | 'server-error';

/** The colour class of a status code: 1xx information, 2xx success, 3xx redirect, 4xx client error, 5xx server error. */
export function statusClass(code: number): StatusClass {
  if (code >= 500) return 'server-error';
  if (code >= 400) return 'client-error';
  if (code >= 300) return 'redirect';
  if (code >= 200) return 'success';
  return 'info';
}

const MEANINGS: Readonly<Record<number, string>> = {
  200: 'The request succeeded.',
  201: 'The request succeeded and a new resource was created.',
  202: 'The request was accepted for processing but is not finished.',
  204: 'The request succeeded and there is no content to return.',
  301: 'The resource has moved permanently to another URL.',
  302: 'The resource is temporarily at another URL.',
  304: 'The resource has not changed since the last request.',
  400: 'The server could not understand the request.',
  401: 'The request needs valid authentication.',
  403: 'The server refuses to act on the request.',
  404: 'The server cannot find the requested resource.',
  405: 'The method is not allowed for this resource.',
  409: 'The request conflicts with the current state of the resource.',
  429: 'Too many requests were sent in a given time.',
  500: 'The server hit an unexpected condition.',
  502: 'The server got an invalid response from an upstream server.',
  503: 'The server is not ready to handle the request.',
  504: 'The upstream server did not answer in time.',
};

const CLASS_MEANINGS: Readonly<Record<StatusClass, string>> = {
  info: 'An informational response: the request is being processed.',
  success: 'The request succeeded.',
  redirect: 'The client needs to take another step, usually to another URL.',
  'client-error': 'The request has a problem.',
  'server-error': 'The server failed to handle a valid request.',
};

/** What a status code means, for the hover of the status. */
export function statusMeaning(code: number): string {
  return MEANINGS[code] ?? CLASS_MEANINGS[statusClass(code)];
}

export interface PhaseTimings {
  readonly dnsMs?: number | undefined;
  readonly connectMs?: number | undefined;
  readonly tlsMs?: number | undefined;
  readonly firstByteMs?: number | undefined;
}

export interface Phase {
  readonly name: string;
  readonly ms: number;
}

/** The phases of a request as durations, from the cumulative times the adapter reports; absent phases are left out. */
export function phasesOf(timings: PhaseTimings, totalMs: number): Phase[] {
  const marks: [string, number | undefined][] = [
    ['DNS lookup', timings.dnsMs],
    ['Connect', timings.connectMs],
    ['TLS handshake', timings.tlsMs],
    ['Waiting (first byte)', timings.firstByteMs],
    ['Download', totalMs],
  ];
  const phases: Phase[] = [];
  let previous = 0;
  for (const [name, end] of marks) {
    if (end === undefined) continue;
    phases.push({ name, ms: Math.max(0, end - previous) });
    previous = Math.max(previous, end);
  }
  return phases;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export interface SizeBreakdown {
  readonly headerBytes: number;
  readonly bodyBytes: number;
  readonly compressed: boolean;
  readonly totalBytes: number;
}

/** The size of a response: the status line and the headers, the body as received, and whether the body is compressed. */
export function sizeBreakdown(response: {
  statusCode: number;
  statusMessage: string;
  httpVersion: string;
  headers: readonly HeaderLike[];
  sizeBytes: number;
}): SizeBreakdown {
  const statusLine = `HTTP/${response.httpVersion} ${String(response.statusCode)} ${response.statusMessage}\r\n`;
  const headerBytes = [statusLine, ...response.headers.map((header) => `${header.name}: ${header.value}\r\n`), '\r\n']
    .map((line) => new TextEncoder().encode(line).length)
    .reduce((sum, length) => sum + length, 0);
  const encoding = headerValue(response.headers, 'content-encoding') ?? 'identity';
  return {
    headerBytes,
    bodyBytes: response.sizeBytes,
    compressed: encoding !== 'identity',
    totalBytes: headerBytes + response.sizeBytes,
  };
}

const CERTIFICATE_PROBLEMS: Readonly<Record<string, string>> = {
  DEPTH_ZERO_SELF_SIGNED_CERT: 'The server uses a self-signed certificate that is not trusted.',
  SELF_SIGNED_CERT_IN_CHAIN: 'A certificate in the chain is self-signed and not trusted.',
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: 'The certificate of the server could not be verified against a trusted authority.',
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: 'The authority that issued the certificate is not known on this computer.',
  CERT_HAS_EXPIRED: 'The certificate of the server has expired.',
  CERT_NOT_YET_VALID: 'The certificate of the server is not valid yet.',
  ERR_TLS_CERT_ALTNAME_INVALID: 'The certificate does not match the host name of the URL.',
  HOSTNAME_MISMATCH: 'The certificate does not match the host name of the URL.',
  ERR_SSL_TLSV13_ALERT_CERTIFICATE_REQUIRED:
    'The server asks for a client certificate. Add one for this host in Settings > Certificates.',
  ERR_SSL_SSLV3_ALERT_BAD_CERTIFICATE:
    'The server did not accept the client certificate. Check the certificate and the passphrase in Settings > Certificates.',
  ERR_SSL_TLSV1_ALERT_UNKNOWN_CA:
    'The server does not trust the authority of the client certificate. Check the certificate in Settings > Certificates.',
};

/** A plain explanation of a TLS error; the code is Node's (for example CERT_HAS_EXPIRED). */
export function explainTlsError(code: string | undefined, message: string): string {
  return (code === undefined ? undefined : CERTIFICATE_PROBLEMS[code]) ?? `The secure connection failed: ${message}`;
}
