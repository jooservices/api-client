import { cookiesOfResponse } from '@api-client/network';
import { useI18n } from '@api-client/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { BodyPanel, type BodyPanelProps } from './body-panel.js';
import { CookiesTab, HeadersTab, cookieDefaults } from './headers-tab.js';

type TabName = 'body' | 'cookies' | 'headers';

export interface ResponseTabsProps extends BodyPanelProps {
  /** The address that was requested: the default domain and path of the cookies. */
  readonly requestUrl: string;
}

/** The Body, Cookies and Headers tabs of a response; the counts show without opening the tab. */
export function ResponseTabs(props: ResponseTabsProps): ReactNode {
  const { t } = useI18n();
  const { response, requestUrl } = props;
  const [active, setActive] = useState<TabName>('body');
  const now = useMemo(() => new Date(), []);
  const cookieCount = cookiesOfResponse(response.headers, cookieDefaults(requestUrl), now).length;
  const tabs: readonly { readonly id: TabName; readonly label: string }[] = [
    { id: 'body', label: 'Body' },
    { id: 'cookies', label: `Cookies (${String(cookieCount)})` },
    { id: 'headers', label: `Headers (${String(response.headers.length)})` },
  ];
  return (
    <div>
      <div role="tablist" aria-label={t('response.parts')}>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            onClick={() => {
              setActive(tab.id);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={tabs.find((tab) => tab.id === active)?.label}>
        {active === 'body' ? <BodyPanel {...props} /> : null}
        {active === 'cookies' ? <CookiesTab headers={response.headers} requestUrl={requestUrl} now={now} /> : null}
        {active === 'headers' ? <HeadersTab headers={response.headers} /> : null}
      </div>
    </div>
  );
}
