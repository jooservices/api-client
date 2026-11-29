import { Dialog } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { ConsoleApi } from './api.js';
import { ConsoleToolbar } from './console-toolbar.js';
import { EntryDetails } from './entry-details.js';
import { NO_FILTER, filterViews, statusOf, timeOf, viewText, type ConsoleFilter } from './filter.js';
import { useConsole } from './use-console.js';

export interface ConsoleDrawerProps {
  readonly api: ConsoleApi;
  /** Changes whenever a request finishes, so that the list is refreshed at once. */
  readonly refreshKey: number;
  readonly onClose: () => void;
}

function RawWarning({
  onConfirm,
  onCancel,
}: {
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}): ReactNode {
  return (
    <Dialog title="Show raw values?" onEscape={onCancel}>
      <p>
        Raw values can contain secrets such as tokens, cookies and passwords. Anyone who can see this screen can read
        them.
      </p>
      <button type="button" onClick={onConfirm}>
        Show raw values
      </button>
      <button type="button" data-autofocus onClick={onCancel}>
        Cancel
      </button>
    </Dialog>
  );
}

/** The console at the bottom of the window: every request of this run with its details, filters and tools. */
export function ConsoleDrawer({ api, refreshKey, onClose }: ConsoleDrawerProps): ReactNode {
  const [state, actions] = useConsole(api, refreshKey);
  const [filter, setFilter] = useState<ConsoleFilter>(NO_FILTER);
  const [timestamps, setTimestamps] = useState(true);
  const [asking, setAsking] = useState(false);
  const shown = filterViews(state.views, filter);
  return (
    <section
      aria-label="Console"
      style={{
        borderTop: '1px solid var(--color-border)',
        height: '40vh',
        overflow: 'auto',
        padding: 'var(--space-2)',
      }}
    >
      <ConsoleToolbar
        filter={filter}
        onFilter={setFilter}
        timestamps={timestamps}
        onTimestamps={setTimestamps}
        showRaw={state.showRaw}
        onToggleRaw={() => {
          if (state.showRaw) actions.hideRawValues();
          else setAsking(true);
        }}
        onClear={actions.clear}
        onCopy={() => {
          void navigator.clipboard.writeText(shown.map(viewText).join('\n\n'));
        }}
        onClose={onClose}
      />
      {state.dropped > 0 ? <p role="status">{String(state.dropped)} older entries were dropped.</p> : null}
      {shown.length === 0 ? <p>No requests yet.</p> : null}
      {shown.map((view) => (
        <details key={view.entry.id} data-level={view.entry.level}>
          <summary>
            {timestamps ? `${timeOf(view.entry.at)} ` : ''}
            <strong>{view.entry.level.toUpperCase()}</strong> {view.entry.method} {view.entry.url} {statusOf(view)}
            {view.entry.totalMs === undefined ? '' : ` ${String(view.entry.totalMs)} ms`}
          </summary>
          <EntryDetails view={view} />
        </details>
      ))}
      {asking ? (
        <RawWarning
          onConfirm={() => {
            setAsking(false);
            actions.showRawValues();
          }}
          onCancel={() => {
            setAsking(false);
          }}
        />
      ) : null}
    </section>
  );
}
