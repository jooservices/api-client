import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Menu, MenuButton, type MenuItem } from './menu.js';

export interface TabView {
  readonly id: string;
  readonly title: string;
  readonly method: string;
  readonly preview: boolean;
  readonly dirty: boolean;
  readonly conflict: boolean;
}

export interface TabsProps {
  readonly tabs: readonly TabView[];
  readonly activeId: string | undefined;
  /** A narrow window shows the open tabs as a dropdown instead of a row. */
  readonly compact: boolean;
  readonly onSelect: (id: string) => void;
  readonly onNew: () => void;
  readonly onClose: (id: string) => void;
  readonly onReorder: (from: string, to: string) => void;
  readonly overflowItems: readonly MenuItem[];
  readonly contextItems: (id: string) => readonly MenuItem[];
}

const METHOD_COLORS: Readonly<Record<string, string>> = {
  GET: '#2e8b57',
  POST: '#b8860b',
  PUT: '#1e6fd9',
  PATCH: '#8a4bd6',
  DELETE: '#c0392b',
};

/** The colour of a method badge; the badge always carries the method as text too. */
export const methodColor = (method: string): string => METHOD_COLORS[method] ?? '#5b6573';

function Badge({ method }: { readonly method: string }): ReactNode {
  return (
    <span data-method={method} style={{ color: methodColor(method), fontWeight: 600, fontSize: 11 }}>
      {method}
    </span>
  );
}

function Compact({ tabs, activeId, onSelect, onNew, overflowItems }: TabsProps): ReactNode {
  return (
    <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
      <select
        aria-label="Open tabs"
        value={activeId ?? ''}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        {tabs.map((tab) => (
          <option key={tab.id} value={tab.id}>
            {tab.method} {tab.title}
            {tab.dirty ? ' (unsaved)' : ''}
          </option>
        ))}
      </select>
      <button type="button" aria-label="New tab" onClick={onNew}>
        +
      </button>
      <MenuButton label="Tab actions" items={overflowItems}>
        ⋯
      </MenuButton>
    </div>
  );
}

/** The row of open tabs (WAI-ARIA tabs pattern) with drag to reorder, a context menu and an overflow menu. */
export function Tabs(props: TabsProps): ReactNode {
  const { tabs, activeId, compact, onSelect, onNew, onClose, onReorder, overflowItems, contextItems } = props;
  const [dragging, setDragging] = useState<string | undefined>(undefined);
  const [menuFor, setMenuFor] = useState<string | undefined>(undefined);
  if (compact) return <Compact {...props} />;
  const move = (event: KeyboardEvent, index: number): void => {
    const last = tabs.length - 1;
    const target = { ArrowRight: Math.min(last, index + 1), ArrowLeft: Math.max(0, index - 1), Home: 0, End: last }[
      event.key
    ];
    const next = target === undefined ? undefined : tabs[target];
    if (next !== undefined) onSelect(next.id);
  };
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', overflow: 'hidden' }}>
      <div
        role="tablist"
        aria-label="Open requests"
        style={{ display: 'flex', gap: 'var(--space-1)', overflow: 'hidden' }}
      >
        {tabs.map((tab, index) => (
          <div
            key={tab.id}
            role="presentation"
            draggable
            onDragStart={() => {
              setDragging(tab.id);
            }}
            onDragOver={(event) => {
              event.preventDefault();
            }}
            onDrop={() => {
              if (dragging !== undefined) onReorder(dragging, tab.id);
              setDragging(undefined);
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              setMenuFor(tab.id);
            }}
            style={{ display: 'flex', position: 'relative', fontStyle: tab.preview ? 'italic' : 'normal' }}
          >
            <button
              type="button"
              role="tab"
              id={`tab-button-${tab.id}`}
              aria-selected={tab.id === activeId}
              tabIndex={tab.id === activeId ? 0 : -1}
              onClick={() => {
                onSelect(tab.id);
              }}
              onKeyDown={(event) => {
                move(event, index);
              }}
            >
              <Badge method={tab.method} /> {tab.title}
              {tab.dirty ? (
                <span role="img" aria-label="Unsaved changes">
                  {' '}
                  ●
                </span>
              ) : null}
              {tab.conflict ? (
                <span role="img" aria-label="Changed elsewhere">
                  {' '}
                  ⚠
                </span>
              ) : null}
            </button>
            <button
              type="button"
              aria-label={`Close ${tab.title}`}
              onClick={() => {
                onClose(tab.id);
              }}
            >
              ×
            </button>
            {menuFor === tab.id ? (
              <Menu
                label={`${tab.title} actions`}
                items={contextItems(tab.id)}
                onClose={() => {
                  setMenuFor(undefined);
                }}
              />
            ) : null}
          </div>
        ))}
      </div>
      <button type="button" aria-label="New tab" onClick={onNew}>
        +
      </button>
      <MenuButton label="Tab actions" items={overflowItems}>
        ⋯
      </MenuButton>
    </div>
  );
}
