import { headerExplanation, headersAsText } from '@api-client/execution';
import { cookiesOfResponse, type ResponseCookie } from '@api-client/network';
import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';

interface HeaderRow {
  readonly name: string;
  readonly value: string;
}

/** The headers of the response as a key/value table; each name explains itself on hover. */
export function HeadersTab({ headers }: { readonly headers: readonly HeaderRow[] }): ReactNode {
  const { t, formatNumber } = useI18n();
  if (headers.length === 0) return <p aria-live="polite">{t('response.noHeaders')}</p>;
  return (
    <div>
      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
        <span>{t('response.headersCount', { count: formatNumber(headers.length) })}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(headersAsText(headers));
          }}
        >
          {t('response.copyAll')}
        </button>
      </div>
      <table aria-label={t('examples.responseHeaders')}>
        <thead>
          <tr>
            <th scope="col">{t('table.key')}</th>
            <th scope="col">{t('table.value')}</th>
          </tr>
        </thead>
        <tbody>
          {headers.map((header, index) => (
            <tr key={`${header.name}:${String(index)}`}>
              <th scope="row" title={headerExplanation(header.name)} style={{ textAlign: 'left' }}>
                {header.name}
              </th>
              <td style={{ overflowWrap: 'anywhere' }}>{header.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The host and the path of the request: what a cookie that names none belongs to. */
export function cookieDefaults(url: string): { readonly host: string; readonly path: string } {
  try {
    const parsed = new URL(url);
    return { host: parsed.hostname, path: parsed.pathname };
  } catch {
    return { host: '', path: '/' };
  }
}

const FLAG = (value: boolean): string => (value ? 'Yes' : 'No');

function CookieRow({ cookie }: { readonly cookie: ResponseCookie }): ReactNode {
  return (
    <tr>
      <th scope="row" style={{ textAlign: 'left' }}>
        {cookie.name}
      </th>
      <td style={{ overflowWrap: 'anywhere' }}>{cookie.value}</td>
      <td>{cookie.domain}</td>
      <td>{cookie.path}</td>
      <td>{cookie.expires}</td>
      <td>{FLAG(cookie.httpOnly)}</td>
      <td>{FLAG(cookie.secure)}</td>
      <td>{cookie.sameSite === '' ? '—' : cookie.sameSite}</td>
    </tr>
  );
}

/** The cookies the response sets: name, value, domain, path, expiry and flags. */
export function CookiesTab({
  headers,
  requestUrl,
  now,
}: {
  readonly headers: readonly HeaderRow[];
  readonly requestUrl: string;
  readonly now: Date;
}): ReactNode {
  const { t, formatNumber } = useI18n();
  const cookies = cookiesOfResponse(headers, cookieDefaults(requestUrl), now);
  if (cookies.length === 0) return <p aria-live="polite">{t('response.noCookies')}</p>;
  return (
    <div>
      <span>{t('response.cookiesCount', { count: formatNumber(cookies.length) })}</span>
      <table aria-label={t('response.cookiesTable')}>
        <thead>
          <tr>
            {['Name', 'Value', 'Domain', 'Path', 'Expires', 'HttpOnly', 'Secure', 'SameSite'].map((title) => (
              <th key={title} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cookies.map((cookie, index) => (
            <CookieRow key={`${cookie.name}:${String(index)}`} cookie={cookie} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
