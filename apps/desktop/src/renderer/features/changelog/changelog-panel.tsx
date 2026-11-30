import { useI18n } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { ChangelogApi, ChangelogEntryView } from './api.js';

export interface ChangelogPanelProps {
  readonly api: ChangelogApi;
  /** The collection whose changelog is shown; undefined while nothing is selected. */
  readonly collectionId: string | undefined;
  /** Any value that changes whenever the collection may have changed, so that the list is read again. */
  readonly refreshOn: unknown;
  /** Called after a revert, so that the tree and the open page are refreshed. */
  readonly onReverted: () => void;
}

const show = (value: unknown): string => (value === undefined ? '(none)' : JSON.stringify(value));

function Diff({ entry }: { readonly entry: ChangelogEntryView }): ReactNode {
  const { t } = useI18n();
  return (
    <ul aria-label={t('changelog.changes')}>
      {entry.changes.map((change) => (
        <li key={change.id}>
          {change.kind} {change.name}
          {change.kind === 'changed' ? (
            <ul>
              {change.fields.map((field) => (
                <li key={field.path}>
                  <code>{field.path}</code>: {show(field.before)} → {show(field.after)}
                </li>
              ))}
            </ul>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function Entry({
  entry,
  newest,
  onRevert,
}: {
  readonly entry: ChangelogEntryView;
  readonly newest: boolean;
  readonly onRevert: () => void;
}): ReactNode {
  const { t, formatDateTime } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <li>
      <div>
        <time dateTime={entry.at}>{formatDateTime(entry.at)}</time> · {entry.profileName}
      </div>
      <div>{entry.summary}</div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? t('changelog.hideChanges') : t('changelog.showChanges')}
      </button>
      <button type="button" disabled={newest} onClick={onRevert}>
        {t('changelog.revertToHere')}
      </button>
      {open ? <Diff entry={entry} /> : null}
    </li>
  );
}

/** The changelog of the selected collection in the right sidebar: each save with its time, profile and diff. */
export function ChangelogPanel({ api, collectionId, refreshOn, onReverted }: ChangelogPanelProps): ReactNode {
  const { t } = useI18n();
  const [loaded, setLoaded] = useState<readonly ChangelogEntryView[]>([]);
  const [message, setMessage] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (collectionId === undefined) return undefined;
    let current = true;
    void api
      .list(collectionId)
      .then((result) => {
        if (!current) return;
        if (result.ok) setLoaded(result.value.entries);
        else setMessage(result.message);
      })
      .catch(() => {
        setMessage('The changelog could not be read.');
      });
    return () => {
      current = false;
    };
  }, [api, collectionId, refreshOn, version]);
  const entries = collectionId === undefined ? [] : loaded;
  const revert = async (entryId: string): Promise<void> => {
    const result = await api.revert(entryId);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setMessage('');
    onReverted();
    setVersion((count) => count + 1);
  };
  return (
    <section aria-label={t('changelog.title')}>
      <h2>{t('changelog.title')}</h2>
      {message === '' ? null : <p role="alert">{message}</p>}
      {collectionId === undefined ? <p>{t('changelog.selectCollection')}</p> : null}
      {collectionId !== undefined && entries.length === 0 ? <p>{t('changelog.empty')}</p> : null}
      <ol>
        {entries.map((entry, index) => (
          <Entry
            key={entry.id}
            entry={entry}
            newest={index === 0}
            onRevert={() => {
              void revert(entry.id);
            }}
          />
        ))}
      </ol>
    </section>
  );
}
