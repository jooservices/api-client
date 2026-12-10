import type { ErrorKind } from '@api-client/execution';

const DNS = new Set(['ENOTFOUND', 'EAI_AGAIN', 'EAI_NODATA', 'EAI_FAIL']);
const TIMEOUT = new Set(['ETIMEDOUT', 'ESOCKETTIMEDOUT']);
const TLS_CODES = new Set([
  'EPROTO',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'CERT_HAS_EXPIRED',
  'CERT_NOT_YET_VALID',
  'HOSTNAME_MISMATCH',
]);

/** The kinds a Node error code maps to, in the order they are tried; anything else is a network error. */
const KINDS: readonly (readonly [(code: string) => boolean, ErrorKind])[] = [
  [(code) => code.startsWith('PROXY_'), 'proxy'],
  [(code) => DNS.has(code), 'dns'],
  [(code) => code === 'ECONNREFUSED', 'refused'],
  [(code) => TIMEOUT.has(code), 'timeout'],
  [(code) => TLS_CODES.has(code) || code.startsWith('ERR_TLS') || code.startsWith('ERR_SSL'), 'tls'],
];

/** Maps a Node network error to the typed error the response pane shows. */
export function errorKind(error: unknown): ErrorKind {
  const code = errorCode(error) ?? '';
  return KINDS.find(([matches]) => matches(code))?.[1] ?? 'network';
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The Node error code (for example `CERT_HAS_EXPIRED`), when there is one. */
export function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined;
}
