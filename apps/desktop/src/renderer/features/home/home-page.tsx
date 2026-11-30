import { useI18n } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { HomeApi, HomeView, RecentElementView } from './api.js';

export interface HomePageProps {
  readonly api: HomeApi;
  /** Changes when something that Home shows may have changed, so that it is read again. */
  readonly refreshKey: unknown;
  readonly onOpenRequest: (element: RecentElementView) => void;
  readonly onOpenCollection: (element: RecentElementView) => void;
  readonly onNewRequest: () => void;
  readonly onNewCollection: () => void;
}

function Recent({
  elements,
  onOpenRequest,
  onOpenCollection,
}: Pick<HomePageProps, 'onOpenRequest' | 'onOpenCollection'> & {
  readonly elements: HomeView['elements'];
}): ReactNode {
  const { t } = useI18n();
  if (elements.length === 0) return <p>{t('home.emptyRecent')}</p>;
  return (
    <ul aria-label={t('home.recentElements')}>
      {elements.map((element) => (
        <li key={element.id}>
          <button
            type="button"
            onClick={() => {
              if (element.kind === 'request') onOpenRequest(element);
              else onOpenCollection(element);
            }}
          >
            {element.kind === 'request' ? `${element.method ?? 'GET'} ` : ''}
            {element.name}
          </button>{' '}
          <span>{element.workspaceName}</span>
        </li>
      ))}
    </ul>
  );
}

function Attention({ items }: { readonly items: HomeView['attention'] }): ReactNode {
  const { t } = useI18n();
  if (items.length === 0) return null;
  return (
    <section aria-label={t('home.attention')}>
      <h2>{t('home.attention')}</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <a href={item.link}>{item.text}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Runs({ runs }: { readonly runs: HomeView['runs'] }): ReactNode {
  const { t, formatNumber } = useI18n();
  if (runs.length === 0) return null;
  return (
    <section aria-label={t('home.recentRuns')}>
      <h2>{t('home.recentRuns')}</h2>
      <ul>
        {runs.map((run) => (
          <li key={run.id}>
            {t('home.runSummary', {
              name: run.name,
              passed: formatNumber(run.passed),
              failed: formatNumber(run.failed),
            })}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The Home page: what needs attention, quick actions, recent elements and runs, and the recent workspaces. */
export function HomePage({ api, refreshKey, ...actions }: HomePageProps): ReactNode {
  const { t } = useI18n();
  const [view, setView] = useState<HomeView | undefined>(undefined);
  useEffect(() => {
    let current = true;
    void api.get().then((loaded) => {
      if (current) setView(loaded);
    });
    return () => {
      current = false;
    };
  }, [api, refreshKey]);
  return (
    <section aria-label={t('header.home')}>
      <h1>{t('header.home')}</h1>
      {view === undefined ? null : <Attention items={view.attention} />}
      <section aria-label={t('home.quickActions')}>
        <h2>{t('home.quickActions')}</h2>
        <button type="button" onClick={actions.onNewRequest}>
          {t('home.newRequest')}
        </button>
        <button type="button" onClick={actions.onNewCollection}>
          {t('collections.newCollection')}
        </button>
        <button type="button" disabled title={t('home.importHint')}>
          {t('action.import')}
        </button>
      </section>
      {view === undefined ? null : (
        <>
          <section aria-label={t('home.recent')}>
            <h2>{t('home.recent')}</h2>
            <Recent
              elements={view.elements}
              onOpenRequest={actions.onOpenRequest}
              onOpenCollection={actions.onOpenCollection}
            />
          </section>
          <Runs runs={view.runs} />
          <section aria-label={t('workspaces.title')}>
            <h2>{t('workspaces.title')}</h2>
            <ul>
              {view.workspaces.map((workspace) => (
                <li key={workspace.id}>{workspace.name}</li>
              ))}
            </ul>
          </section>
        </>
      )}
    </section>
  );
}
