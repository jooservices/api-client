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
      aria-label="Trash"
      style={{
        borderTop: '1px solid var(--color-border)',
        maxHeight: '40vh',
        overflow: 'auto',
        padding: 'var(--space-2)',
      }}
    >
      <button type="button" onClick={onClose}>
        Close
      </button>
      <h2>Trash</h2>
      {message === '' ? null : <p role="alert">{message}</p>}
      <p>Deleted collections are kept for {trash.retentionDays} days. Items older than that are removed for good.</p>
      {trash.items.length === 0 ? <p>The trash is empty.</p> : null}
      <ul>
        {trash.items.map((item) => (
          <li key={item.id}>
            <strong>{item.name}</strong> · deleted{' '}
            <time dateTime={item.deletedAt}>{new Date(item.deletedAt).toLocaleString()}</time> by {item.deletedBy} ·{' '}
            {item.requestCount} requests
            <button
              type="button"
              onClick={() => {
                void recover(item.id);
              }}
            >
              Recover
            </button>
            {confirming === item.id ? (
              <button
                type="button"
                onClick={() => {
                  void deleteForever(item.id);
                }}
              >
                Confirm permanent delete
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirming(item.id);
                }}
              >
                Permanently delete
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
