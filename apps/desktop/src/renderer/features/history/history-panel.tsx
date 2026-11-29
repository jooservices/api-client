import { Dialog, VirtualList } from '@api-client/ui';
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
  const set = (change: Partial<FilterForm>): void => {
    onChange({ ...form, ...change });
  };
  return (
    <form
      aria-label="History filters"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <input
        type="search"
        aria-label="Filter history"
        placeholder="Filter by URL"
        value={form.text}
        onChange={(event) => {
          set({ text: event.target.value });
        }}
      />
      <Select
        label="Method"
        value={form.method}
        options={METHODS}
        onChange={(method) => {
          set({ method });
        }}
      />
      <Select
        label="Status"
        value={form.statusClass}
        options={STATUS_CLASSES}
        onChange={(statusClass) => {
          set({ statusClass });
        }}
      />
      <Select
        label="Protocol"
        value={form.protocol}
        options={['http']}
        onChange={(protocol) => {
          set({ protocol });
        }}
      />
      <input
        type="date"
        aria-label="From date"
        value={form.from}
        onChange={(event) => {
          set({ from: event.target.value });
        }}
      />
      <input
        type="date"
        aria-label="To date"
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
          Reset filters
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
  return (
    <div role="toolbar" aria-label="History actions">
      <button type="button" disabled={state.selected.size === 0} onClick={actions.removeSelected}>
        Delete selected
      </button>
      <button type="button" disabled={state.selected.size !== 2} onClick={actions.compare}>
        Compare
      </button>
      <button
        type="button"
        disabled={state.entries.length === 0}
        onClick={() => {
          actions.askClear(true);
        }}
      >
        Clear all
      </button>
      <button type="button" onClick={onSettings}>
        Settings
      </button>
    </div>
  );
}

function ClearDialog({ actions }: { readonly actions: HistoryActions }): ReactNode {
  return (
    <Dialog
      title="Clear all history?"
      onEscape={() => {
        actions.askClear(false);
      }}
    >
      <p>Every request of this workspace is removed from the history. This cannot be undone.</p>
      <button type="button" onClick={actions.clear}>
        Clear all
      </button>
      <button
        type="button"
        data-autofocus
        onClick={() => {
          actions.askClear(false);
        }}
      >
        Cancel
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
  const [state, actions] = useHistory(api, workspaceId, refreshKey);
  const [settings, setSettings] = useState<HistorySettingsView | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (editing) void api.settings().then(setSettings);
  }, [api, editing]);
  const rows = useMemo(() => toRows(state.entries, new Date()), [state.entries]);
  return (
    <section aria-label="History">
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
          {isFiltering(state.form) ? 'No request matches the filters.' : 'No requests sent yet.'}
        </p>
      ) : (
        <VirtualList
          label="History entries"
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
          Show more
        </button>
      ) : null}
      {state.confirmingClear ? <ClearDialog actions={actions} /> : null}
      {state.comparison === undefined ? null : (
        <CompareDialog comparison={state.comparison} onClose={actions.closeComparison} />
      )}
    </section>
  );
}
