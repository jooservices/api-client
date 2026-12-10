import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { ExecutionResultMessage } from '../../../shared/execution-channels.js';
import { explainTlsError } from './stats.js';

type ErrorView = NonNullable<ExecutionResultMessage['error']>;

const TITLES = {
  dns: 'The host name could not be found',
  refused: 'The connection was refused',
  timeout: 'The request timed out',
  tls: 'The secure connection failed',
  proxy: 'The proxy could not be used',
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
  const { t } = useI18n();
  return (
    <section aria-label={t('response.errorTitle')} role="alert">
      <h3>{TITLES[error.kind]}</h3>
      <p>{error.kind === 'tls' ? explainTlsError(error.code, error.message) : error.message}</p>
      {error.kind === 'tls' ? (
        <>
          <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button type="button" disabled={!verifyTls} onClick={onDisableVerification}>
              {t('response.disableSsl')}
            </button>
            <button type="button" disabled title={t('response.settingsHint')}>
              {t('header.settings')}
            </button>
            <button type="button" disabled={onOpenConsole === undefined} onClick={onOpenConsole}>
              {t('console.title')}
            </button>
          </div>
          <details>
            <summary>{t('response.troubleshooting')}</summary>
            <ul>
              <li>{t('response.tlsTipHost')}</li>
              <li>{t('response.tlsTipCa')}</li>
              <li>{t('response.tlsTipDate')}</li>
              <li>{t('response.tlsTipScope')}</li>
            </ul>
          </details>
        </>
      ) : null}
      {error.kind === 'proxy' ? (
        <details open>
          <summary>{t('response.troubleshooting')}</summary>
          <ul>
            <li>{t('response.proxyTipSettings')}</li>
            <li>{t('response.proxyTipAuth')}</li>
            <li>{t('response.proxyTipEnvironment')}</li>
            <li>{t('response.proxyTipStartUnix')}</li>
            <li>{t('response.proxyTipStartWindows')}</li>
          </ul>
        </details>
      ) : null}
    </section>
  );
}
