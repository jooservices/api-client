import type { ReactNode } from 'react';
import type { ExecutionResultMessage } from '../../../shared/execution-channels.js';
import { explainTlsError } from './stats.js';

type ErrorView = NonNullable<ExecutionResultMessage['error']>;

const TITLES = {
  dns: 'The host name could not be found',
  refused: 'The connection was refused',
  timeout: 'The request timed out',
  tls: 'The secure connection failed',
  network: 'The network request failed',
  invalid: 'The request is not valid',
  protected: 'The request needs a confirmation in a protected environment',
} as const;

export interface ErrorPanelProps {
  readonly error: ErrorView;
  /** True while certificate verification is on for the request. */
  readonly verifyTls: boolean;
  readonly onDisableVerification: () => void;
  /** Opens the console where the request is shown; without it the button is disabled. */
  readonly onOpenConsole?: (() => void) | undefined;
}

/** A failed request: the typed error and, for a certificate problem, what it means and what can be done. */
export function ErrorPanel({ error, verifyTls, onDisableVerification, onOpenConsole }: ErrorPanelProps): ReactNode {
  return (
    <section aria-label="Error" role="alert">
      <h3>{TITLES[error.kind]}</h3>
      <p>{error.kind === 'tls' ? explainTlsError(error.code, error.message) : error.message}</p>
      {error.kind === 'tls' ? (
        <>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button type="button" disabled={!verifyTls} onClick={onDisableVerification}>
              Disable SSL verification for this request
            </button>
            <button type="button" disabled title="Available with settings">
              Settings
            </button>
            <button type="button" disabled={onOpenConsole === undefined} onClick={onOpenConsole}>
              Console
            </button>
          </div>
          <details>
            <summary>Troubleshooting help</summary>
            <ul>
              <li>Check that the URL uses the host name written in the certificate.</li>
              <li>A self-signed or private certificate authority is not trusted by this computer.</li>
              <li>Check the date of this computer: a certificate is valid only between two dates.</li>
              <li>Disabling verification affects this request only and the request shows it.</li>
            </ul>
          </details>
        </>
      ) : null}
    </section>
  );
}
