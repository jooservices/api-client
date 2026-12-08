import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import { COLLECTION_STATUS_OPTIONS } from '../../../shared/collection-channels.js';
import type { OverviewView } from './api.js';
import { TagsEditor } from './tags-editor.js';

const COLLECTION_TABS = ['Overview', 'Authorization', 'Scripts', 'Variables', 'Runs', 'Settings'] as const;
const FOLDER_TABS = ['Overview', 'Authorization', 'Scripts'] as const;

const LATER: Readonly<Record<string, string>> = {
  Authorization: 'Authorization is set up with the authorization settings.',
  Scripts: 'Scripts run before and after requests once scripting is available.',
  Variables: 'Variables arrive with environments and variables.',
  Runs: 'Runs appear here after the collection runner is available.',
  Settings: 'Collection settings arrive with the settings pages.',
};

function Overview({
  overview,
  onDescription,
  onTags,
  onStatus,
  onAddRequest,
}: {
  readonly overview: OverviewView;
  readonly onDescription: (description: string) => void;
  readonly onTags: (tags: readonly string[]) => void;
  readonly onStatus: (status: string) => void;
  readonly onAddRequest: () => void;
}): ReactNode {
  const { t, formatDateTime, formatNumber } = useI18n();
  const { node } = overview;
  const [draft, setDraft] = useState<string | undefined>(undefined);
  const empty = overview.requestCount === 0 && overview.folderCount === 0;
  const text = draft ?? node.description;
  return (
    <div>
      {empty ? (
        <button type="button" onClick={onAddRequest}>
          {t('collections.addRequest')}
        </button>
      ) : null}
      <label>
        {t('common.description')}
        <textarea
          value={text}
          onChange={(event) => {
            setDraft(event.target.value);
          }}
          onBlur={() => {
            if (draft !== undefined && draft !== node.description) onDescription(draft);
            setDraft(undefined);
          }}
        />
      </label>
      <button type="button" disabled title={t('collections.docsHint')}>
        {t('collections.viewDocs')}
      </button>
      <dl aria-label={t('common.details')}>
        <dt>{t('common.created')}</dt>
        <dd>{formatDateTime(node.createdAt)}</dd>
        <dt>{t('common.modified')}</dt>
        <dd>{formatDateTime(node.modifiedAt)}</dd>
        <dt>{t('collections.requestsCount')}</dt>
        <dd>{formatNumber(overview.requestCount)}</dd>
        <dt>{t('common.id')}</dt>
        <dd>{node.id}</dd>
      </dl>
      {node.kind === 'collection' ? (
        <>
          <TagsEditor tags={node.tags} onChange={onTags} />
          <label>
            {t('common.status')}
            <select
              value={node.status}
              onChange={(event) => {
                onStatus(event.target.value);
              }}
            >
              {COLLECTION_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </>
      ) : null}
      <h3>{t('home.recentRuns')}</h3>
      {overview.recentRuns.length === 0 ? <p>{t('collections.noRuns')}</p> : <p>{overview.recentRuns.join(', ')}</p>}
    </div>
  );
}

export interface CollectionPageProps {
  readonly overview: OverviewView;
  readonly onDescription: (description: string) => void;
  /** Tags and status can be set on a collection only. */
  readonly onTags: (tags: readonly string[]) => void;
  readonly onStatus: (status: string) => void;
  readonly onAddRequest: () => void;
  /** The Variables tab of a collection; without it the tab says so. */
  readonly variables?: ReactNode;
  /** The Authorization tab; without it the tab says so. */
  readonly authorization?: ReactNode;
  /** The tab shown first; "Edit in parent" opens the Authorization tab. */
  readonly initialTab?: string;
}

/** The page of a collection or a folder: its tabs; tabs of later features show an empty state until then. */
export function CollectionPage({
  overview,
  onDescription,
  onTags,
  onStatus,
  onAddRequest,
  variables,
  authorization,
  initialTab,
}: CollectionPageProps): ReactNode {
  const { t } = useI18n();
  const tabs = overview.node.kind === 'collection' ? COLLECTION_TABS : FOLDER_TABS;
  const [chosen, setChosen] = useState<string>(initialTab ?? 'Overview');
  const active = chosen;
  return (
    <section
      aria-label={
        overview.node.kind === 'collection'
          ? t('collections.collectionHeading', { name: overview.node.name })
          : t('collections.folderHeading', { name: overview.node.name })
      }
    >
      <h2>{overview.node.name}</h2>
      <div role="tablist" aria-label={t('collections.tabsLabel')}>
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={active === tab}
            onClick={() => {
              setChosen(tab);
            }}
          >
            {tab}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={active}>
        {active === 'Overview' ? (
          <Overview
            key={overview.node.id}
            overview={overview}
            onDescription={onDescription}
            onTags={onTags}
            onStatus={onStatus}
            onAddRequest={onAddRequest}
          />
        ) : active === 'Variables' && variables !== undefined ? (
          variables
        ) : active === 'Authorization' && authorization !== undefined ? (
          authorization
        ) : (
          <p>{LATER[active]}</p>
        )}
      </div>
    </section>
  );
}
