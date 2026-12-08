import {
  CALCULATED,
  ORIGIN_SOURCES,
  bodyHeaderInfo,
  resolveHeaders,
  urlToSend,
  type HttpRequest,
} from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';

export interface HiddenHeadersProps {
  readonly request: HttpRequest;
  /** The Authorization header value the authorization generates; the row shows it with origin Authorization. */
  readonly authorization?: string | undefined;
  readonly onToggle: (name: string, disabled: boolean) => void;
}

/**
 * The headers the client generates, with who sets each one (shown when hovering the origin), a switch to leave one out,
 * and a mark when a header written by the user wins over the generated one.
 */
export function HiddenHeaders({ request, authorization, onToggle }: HiddenHeadersProps): ReactNode {
  const { t } = useI18n();
  const generated = resolveHeaders(request, {
    url: urlToSend(request),
    token: CALCULATED,
    body: bodyHeaderInfo(request.body),
    ...(authorization === undefined ? {} : { authorization }),
  }).entries.filter((entry) => entry.origin !== 'user');
  return (
    <table aria-label={t('headers.hidden')}>
      <thead>
        <tr>
          <th scope="col">
            <span className="visually-hidden">{t('headers.sent')}</span>
          </th>
          <th scope="col">{t('table.key')}</th>
          <th scope="col">{t('table.value')}</th>
          <th scope="col">{t('headers.setBy')}</th>
          <th scope="col">{t('common.status')}</th>
        </tr>
      </thead>
      <tbody>
        {generated.map((entry) => (
          <tr key={entry.name}>
            <td>
              <input
                type="checkbox"
                aria-label={t('headers.sendHeader', { name: entry.name })}
                checked={entry.status === 'sent'}
                disabled={entry.status === 'overridden'}
                onChange={(event) => {
                  onToggle(entry.name, !event.target.checked);
                }}
              />
            </td>
            <td>{entry.name}</td>
            <td>{entry.value}</td>
            <td title={t('headers.setByOrigin', { origin: entry.origin, source: ORIGIN_SOURCES[entry.origin] })}>
              <button
                type="button"
                disabled
                title={t('headers.originOpensLater', { source: ORIGIN_SOURCES[entry.origin] })}
              >
                {ORIGIN_SOURCES[entry.origin]}
              </button>
            </td>
            <td>
              {entry.status === 'overridden' ? t('headers.statusOverridden') : null}
              {entry.status === 'disabled' ? t('headers.statusNotSent') : null}
              {entry.status === 'sent' ? t('headers.sent') : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
