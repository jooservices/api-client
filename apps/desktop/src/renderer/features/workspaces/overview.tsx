import { Markdown } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { OverviewView, WorkspaceView } from './api.js';

export interface OverviewProps {
  readonly overview: OverviewView;
  readonly others: readonly WorkspaceView[];
  readonly onTransfer: (action: 'move' | 'copy', ids: readonly string[], toWorkspaceId: string) => Promise<void>;
}

const countText = (counts: OverviewView['counts']): string => {
  const parts = Object.entries(counts).map(([kind, n]) => `${String(n)} ${kind}${n === 1 ? '' : 's'}`);
  return parts.length === 0 ? 'No elements yet' : parts.join(', ');
};

function Transfer({
  others,
  selected,
  onTransfer,
}: {
  readonly others: readonly [WorkspaceView, ...WorkspaceView[]];
  readonly selected: readonly string[];
  readonly onTransfer: OverviewProps['onTransfer'];
}): ReactNode {
  const [target, setTarget] = useState('');
  const to = target === '' ? others[0].id : target;
  const disabled = selected.length === 0;
  const send = (action: 'move' | 'copy'): void => {
    void onTransfer(action, selected, to);
  };
  return (
    <div role="group" aria-label="Move or copy elements">
      <label>
        Target workspace
        <select
          value={to}
          onChange={(event) => {
            setTarget(event.target.value);
          }}
        >
          {others.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          send('move');
        }}
      >
        Move selected
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          send('copy');
        }}
      >
        Copy selected
      </button>
    </div>
  );
}

/** The overview of a workspace: description, pinned readme, element counts and elements, and recent activity. */
export function Overview({ overview, others, onTransfer }: OverviewProps): ReactNode {
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [first, ...rest] = others;
  const toggle = (id: string): void => {
    setSelected(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id]);
  };
  return (
    <section aria-label="Workspace overview">
      <p>{overview.workspace.description}</p>
      <p aria-label="Element counts">{countText(overview.counts)}</p>
      {overview.readme === undefined ? null : (
        <article aria-label="Pinned document">
          <h3>{overview.readme.title}</h3>
          <Markdown source={overview.readme.body} />
        </article>
      )}
      <ul aria-label="Elements">
        {overview.elements.map((element) => (
          <li key={element.id}>
            <label>
              <input
                type="checkbox"
                checked={selected.includes(element.id)}
                onChange={() => {
                  toggle(element.id);
                }}
              />
              {element.name} ({element.kind})
            </label>
          </li>
        ))}
      </ul>
      {overview.elements.length > 0 && first !== undefined ? (
        <Transfer others={[first, ...rest]} selected={selected} onTransfer={onTransfer} />
      ) : null}
      <ul aria-label="Recent activity">
        {overview.activity.map((entry, index) => (
          <li key={`${entry.at}-${String(index)}`}>{entry.text}</li>
        ))}
      </ul>
    </section>
  );
}
