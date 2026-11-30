import { useI18n } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { ChangelogApi, TrashView } from './api.js';

export interface TrashDrawerProps {
  readonly api: ChangelogApi;
  readonly workspaceId: string | undefined;
  /** Any value that changes whenever a collection may have been deleted or recovered, so that the list is read again. */
  readonly refreshOn: unknown;
  /** Called after a collection was recovered, so that the tree is refreshed. */
  readonly onRecovered: () => void;
  readonly onClose: () => void;
}

/** The trash at the bottom of the window: deleted collections with the deletion date, Recover and Permanently delete. */
export function TrashDrawer({ api, workspaceId, refreshOn, onRecovered, onClose }: TrashDrawerProps): ReactNode {
  const { t, formatDateTime, formatNumber } = useI18n();
  const [trash, setTrash] = useState<TrashView>({ items: [], retentionDays: 30 });
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState<string | undefined>(undefined);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (workspaceId === undefined) return undefined;
    let current = true;
    void api
      .trash(workspaceId)
      .then((result) => {
        if (!current) return;
        if (result.ok) setTrash(result.value);
        else setMessage(result.message);
      })
      .catch(() => {
        setMessage('The trash could not be read.');
      });
    return () => {
      current = false;
    };
  }, [api, workspaceId, refreshOn, version]);
  const reload = (): void => {
    setVersion((count) => count + 1);
  };
  const recover = async (id: string): Promise<void> => {
    const result = await api.recover(id);
    if (result.ok) onRecovered();
    else setMessage(result.message);
    reload();
  };
  const deleteForever = async (id: string): Promise<void> => {
    setConfirming(undefined);
    const result = await api.deleteForever(id);
    if (!result.ok) setMessage(result.message);
    reload();
  };
  return (
    <section
      aria-label={t('trash.title')}
      style={{
        borderTop: '1px solid var(--color-border)',
        maxHeight: '40vh',
        overflow: 'auto',
        padding: 'var(--space-2)',
      }}
    >
      <button type="button" onClick={onClose}>
        {t('action.close')}
      </button>
      <h2>{t('trash.title')}</h2>
      {message === '' ? null : <p role="alert">{message}</p>}
      <p>{t('trash.retention', { days: formatNumber(trash.retentionDays) })}</p>
      {trash.items.length === 0 ? <p>{t('trash.empty')}</p> : null}
      <ul>
        {trash.items.map((item) => (
          <li key={item.id}>
            <strong>{item.name}</strong>
            {' · '}
            {t('trash.deletedPrefix')} <time dateTime={item.deletedAt}>{formatDateTime(item.deletedAt)}</time>{' '}
            {t('trash.deletedBy', { by: item.deletedBy, count: formatNumber(item.requestCount) })}
            <button
              type="button"
              onClick={() => {
                void recover(item.id);
              }}
            >
              {t('recovery.recover')}
            </button>
            {confirming === item.id ? (
              <button
                type="button"
                onClick={() => {
                  void deleteForever(item.id);
                }}
              >
                {t('trash.confirmPermanentDelete')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirming(item.id);
                }}
              >
                {t('trash.permanentDelete')}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
