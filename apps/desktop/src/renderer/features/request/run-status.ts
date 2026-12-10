import type { ExecutionResultMessage } from '../../../shared/execution-channels.js';

/** What a tab knows about its last Send. */
export type RunState =
  | { readonly status: 'idle' }
  | { readonly status: 'sending'; readonly requestId: string; readonly receiving?: string }
  | { readonly status: 'finished'; readonly outcome: ExecutionResultMessage };

export const IDLE: RunState = { status: 'idle' };

const ERROR_TITLES = {
  dns: 'The host name could not be found',
  refused: 'The connection was refused',
  timeout: 'The request timed out',
  tls: 'The secure connection failed',
  proxy: 'The proxy could not be used',
  network: 'The network request failed',
  invalid: 'The request is not valid',
  protected: 'The request needs a confirmation in a protected environment',
} as const;

const size = (bytes: number): string => (bytes < 1024 ? `${String(bytes)} B` : `${(bytes / 1024).toFixed(1)} KB`);

/** The line shown under the URL bar: progress, the result, "Request cancelled" or the typed error. */
export function describeRun(run: RunState): string {
  if (run.status === 'idle') return '';
  if (run.status === 'sending') return run.receiving === undefined ? 'Sending…' : `Receiving ${run.receiving}…`;
  const { outcome } = run;
  if (outcome.outcome === 'cancelled') return 'Request cancelled';
  if (outcome.response !== undefined) {
    const { statusCode, statusMessage, totalMs, sizeBytes } = outcome.response;
    return `${String(statusCode)} ${statusMessage} · ${String(totalMs)} ms · ${size(sizeBytes)}`;
  }
  const error = outcome.error ?? { kind: 'network' as const, message: '' };
  return `${ERROR_TITLES[error.kind]}: ${error.message}`;
}
