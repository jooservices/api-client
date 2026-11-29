import { groupByDay } from '@api-client/requests';
import { methodColor, useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { HistoryEntryView } from './api.js';

export const ROW_HEIGHT = 32;

/** The list is flat so that it can be windowed: a heading per day, then the entries of that day. */
export type HistoryRow =
  | { readonly kind: 'day'; readonly key: string; readonly label: string }
  | { readonly kind: 'entry'; readonly key: string; readonly entry: HistoryEntryView };

export function toRows(entries: readonly HistoryEntryView[], now: Date): HistoryRow[] {
  return groupByDay(entries, now).flatMap((group) => [
    { kind: 'day' as const, key: `day-${group.label}`, label: group.label },
    ...group.entries.map((entry) => ({ kind: 'entry' as const, key: entry.id, entry })),
  ]);
}

const OUTCOME_TEXT = { completed: 'Done', failed: 'Failed', cancelled: 'Cancelled' } as const;

/** "200 OK", or the way the send ended when there was no response. */
export function statusText(entry: HistoryEntryView): string {
  return entry.statusCode === undefined ? OUTCOME_TEXT[entry.outcome] : String(entry.statusCode);
}

export interface RowActions {
  readonly selected: ReadonlySet<string>;
  readonly onToggle: (id: string) => void;
  readonly onOpen: (entry: HistoryEntryView) => void;
  readonly onRemove: (id: string) => void;
}

/** One row of the list: a day heading or an entry with its checkbox, its summary and its actions. */
export function Row({ row, actions }: { readonly row: HistoryRow; readonly actions: RowActions }): ReactNode {
  const { t, formatTime } = useI18n();
  if (row.kind === 'day') {
    return (
      <h3 style={{ margin: 0, padding: 'var(--space-1) var(--space-2)', fontSize: 12 }} aria-label={row.label}>
        {row.label}
      </h3>
    );
  }
  const { entry } = row;
  const name = `${entry.method} ${entry.url}`;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)' }}>
      <input
        type="checkbox"
        aria-label={t('history.selectEntry', { name })}
        checked={actions.selected.has(entry.id)}
        onChange={() => {
          actions.onToggle(entry.id);
        }}
      />
      <button
        type="button"
        title={entry.url}
        onClick={() => {
          actions.onOpen(entry);
        }}
        style={{ flex: 1, textAlign: 'left', display: 'flex', gap: 'var(--space-2)', minWidth: 0 }}
      >
        <span style={{ color: methodColor(entry.method), fontWeight: 600, fontSize: 11 }}>{entry.method}</span>
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{entry.url}</span>
        <span>{statusText(entry)}</span>
        <span>{formatTime(entry.sentAt, { hour: '2-digit', minute: '2-digit' })}</span>
      </button>
      <button type="button" aria-label={t('history.saveEntry', { name })} title={t('history.saveHint')} disabled>
        {t('action.save')}
      </button>
      <button
        type="button"
        aria-label={t('history.deleteEntry', { name })}
        onClick={() => {
          actions.onRemove(entry.id);
        }}
      >
        {t('action.delete')}
      </button>
    </div>
  );
}
