import { Dialog, VirtualList, useI18n } from '@api-client/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { HistoryApi, HistoryEntryView, HistorySettingsView } from './api.js';
import { CompareDialog } from './compare-dialog.js';
import { STATUS_CLASSES, isFiltering, type FilterForm, EMPTY_FILTER } from './filter-form.js';
import { HistorySettings } from './history-settings.js';
import { ROW_HEIGHT, Row, toRows } from './history-rows.js';
import { useHistory, type HistoryActions, type HistoryState } from './use-history.js';

const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as const;
const LIST_HEIGHT = 360;

function Select({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly string[];
  readonly onChange: (value: string) => void;
}): ReactNode {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => {
        onChange(event.target.value);
      }}
    >
      <option value="">{label}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

function Filters({
  form,
  onChange,
}: {
  readonly form: FilterForm;
  readonly onChange: (form: FilterForm) => void;
}): ReactNode {
  const { t } = useI18n();
  const set = (change: Partial<FilterForm>): void => {
    onChange({ ...form, ...change });
  };
  return (
    <form
      aria-label={t('history.filters')}
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <input
        type="search"
        aria-label={t('history.filterAria')}
        placeholder={t('history.filterPlaceholder')}
        value={form.text}
        onChange={(event) => {
          set({ text: event.target.value });
        }}
      />
      <Select
        label={t('history.method')}
        value={form.method}
        options={METHODS}
        onChange={(method) => {
          set({ method });
        }}
      />
      <Select
        label={t('common.status')}
        value={form.statusClass}
        options={STATUS_CLASSES}
        onChange={(statusClass) => {
          set({ statusClass });
        }}
      />
      <Select
        label={t('history.protocol')}
        value={form.protocol}
        options={['http']}
        onChange={(protocol) => {
          set({ protocol });
        }}
      />
      <input
        type="date"
        aria-label={t('history.fromDate')}
        value={form.from}
        onChange={(event) => {
          set({ from: event.target.value });
        }}
      />
      <input
        type="date"
        aria-label={t('history.toDate')}
        value={form.to}
        onChange={(event) => {
          set({ to: event.target.value });
        }}
      />
      {isFiltering(form) ? (
        <button
          type="button"
          onClick={() => {
            onChange(EMPTY_FILTER);
          }}
        >
          {t('history.resetFilters')}
        </button>
      ) : null}
    </form>
  );
}

function Toolbar({
  state,
  actions,
  onSettings,
}: {
  readonly state: HistoryState;
  readonly actions: HistoryActions;
  readonly onSettings: () => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <div role="toolbar" aria-label={t('history.actions')}>
      <button type="button" disabled={state.selected.size === 0} onClick={actions.removeSelected}>
        {t('history.deleteSelected')}
      </button>
      <button type="button" disabled={state.selected.size !== 2} onClick={actions.compare}>
        {t('history.compare')}
      </button>
      <button
        type="button"
        disabled={state.entries.length === 0}
        onClick={() => {
          actions.askClear(true);
        }}
      >
        {t('history.clearAll')}
      </button>
      <button type="button" onClick={onSettings}>
        {t('header.settings')}
      </button>
    </div>
  );
}

function ClearDialog({ actions }: { readonly actions: HistoryActions }): ReactNode {
  const { t } = useI18n();
  return (
    <Dialog
      title={t('history.clearTitle')}
      onEscape={() => {
        actions.askClear(false);
      }}
    >
      <p>{t('history.clearMessage')}</p>
      <button type="button" onClick={actions.clear}>
        {t('history.clearAll')}
      </button>
      <button
        type="button"
        data-autofocus
        onClick={() => {
          actions.askClear(false);
        }}
      >
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}

/** The History panel of the sidebar: filters, entries by day, selection, compare, clear and settings. */
export function HistoryPanel({
  api,
  workspaceId,
  refreshKey,
  onOpen,
}: {
  readonly api: HistoryApi;
  readonly workspaceId: string;
  /** Changes whenever a request finishes, so that the list shows it. */
  readonly refreshKey: number;
  readonly onOpen: (entry: HistoryEntryView) => void;
}): ReactNode {
  const { t } = useI18n();
  const [state, actions] = useHistory(api, workspaceId, refreshKey);
  const [settings, setSettings] = useState<HistorySettingsView | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (editing) void api.settings().then(setSettings);
  }, [api, editing]);
  const rows = useMemo(() => toRows(state.entries, new Date()), [state.entries]);
  return (
    <section aria-label={t('history.title')}>
      <Filters form={state.form} onChange={actions.setForm} />
      <Toolbar
        state={state}
        actions={actions}
        onSettings={() => {
          setEditing(!editing);
        }}
      />
      {editing && settings !== undefined ? (
        <HistorySettings
          api={api}
          initial={settings}
          onSaved={() => {
            setEditing(false);
          }}
        />
      ) : null}
      {state.entries.length === 0 ? (
        <p style={{ padding: 'var(--space-2)' }}>
          {isFiltering(state.form) ? t('history.noMatches') : t('history.empty')}
        </p>
      ) : (
        <VirtualList
          label={t('history.entriesLabel')}
          role="list"
          items={rows}
          rowHeight={ROW_HEIGHT}
          height={LIST_HEIGHT}
          rowKey={(row) => row.key}
          renderRow={(row) => (
            <Row
              row={row}
              actions={{ selected: state.selected, onToggle: actions.toggle, onOpen, onRemove: actions.removeOne }}
            />
          )}
        />
      )}
      {state.hasMore ? (
        <button type="button" onClick={actions.more}>
          {t('history.showMore')}
        </button>
      ) : null}
      {state.confirmingClear ? <ClearDialog actions={actions} /> : null}
      {state.comparison === undefined ? null : (
        <CompareDialog comparison={state.comparison} onClose={actions.closeComparison} />
      )}
    </section>
  );
}
