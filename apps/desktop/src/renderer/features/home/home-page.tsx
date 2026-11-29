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
  if (elements.length === 0) return <p>Nothing here yet. Create a request or a collection to start.</p>;
  return (
    <ul aria-label="Recent elements">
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
  if (items.length === 0) return null;
  return (
    <section aria-label="Needs your attention">
      <h2>Needs your attention</h2>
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
  if (runs.length === 0) return null;
  return (
    <section aria-label="Recent runs">
      <h2>Recent runs</h2>
      <ul>
        {runs.map((run) => (
          <li key={run.id}>
            {run.name}: {run.passed} passed, {run.failed} failed
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The Home page: what needs attention, quick actions, recent elements and runs, and the recent workspaces. */
export function HomePage({ api, refreshKey, ...actions }: HomePageProps): ReactNode {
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
    <section aria-label="Home">
      <h1>Home</h1>
      {view === undefined ? null : <Attention items={view.attention} />}
      <section aria-label="Quick actions">
        <h2>Quick actions</h2>
        <button type="button" onClick={actions.onNewRequest}>
          New request
        </button>
        <button type="button" onClick={actions.onNewCollection}>
          New collection
        </button>
        <button type="button" disabled title="Import arrives with import and export">
          Import
        </button>
      </section>
      {view === undefined ? null : (
        <>
          <section aria-label="Recent">
            <h2>Recent</h2>
            <Recent
              elements={view.elements}
              onOpenRequest={actions.onOpenRequest}
              onOpenCollection={actions.onOpenCollection}
            />
          </section>
          <Runs runs={view.runs} />
          <section aria-label="Workspaces">
            <h2>Workspaces</h2>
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
