import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useI18n } from './i18n.js';
import { Menu, MenuButton, type MenuItem } from './menu.js';
import { useCommandTitle } from './shortcut-hints.js';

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
  GET: 'var(--color-method-get)',
  POST: 'var(--color-method-post)',
  PUT: 'var(--color-method-put)',
  PATCH: 'var(--color-method-patch)',
  DELETE: 'var(--color-method-delete)',
};

/** The colour of a method badge; the badge always carries the method as text too. */
export const methodColor = (method: string): string => METHOD_COLORS[method] ?? 'var(--color-muted)';

function Badge({ method }: { readonly method: string }): ReactNode {
  return (
    <span data-method={method} style={{ color: methodColor(method), fontWeight: 600, fontSize: 11 }}>
      {method}
    </span>
  );
}

function Compact({ tabs, activeId, onSelect, onNew, overflowItems }: TabsProps): ReactNode {
  const { t } = useI18n();
  const newTitle = useCommandTitle('newTab', t('tabs.newTab'));
  return (
    <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
      <select
        aria-label={t('tabs.openTabs')}
        value={activeId ?? ''}
        onChange={(event) => {
          onSelect(event.target.value);
        }}
      >
        {tabs.map((tab) => (
          <option key={tab.id} value={tab.id}>
            {tab.method} {tab.title}
            {tab.dirty ? t('tabs.unsavedSuffix') : ''}
          </option>
        ))}
      </select>
      <button type="button" aria-label={t('tabs.newTab')} title={newTitle} onClick={onNew}>
        +
      </button>
      <MenuButton label={t('tabs.actions')} items={overflowItems}>
        ⋯
      </MenuButton>
    </div>
  );
}

/** The row of open tabs (WAI-ARIA tabs pattern) with drag to reorder, a context menu and an overflow menu. */
export function Tabs(props: TabsProps): ReactNode {
  const { t } = useI18n();
  const newTitle = useCommandTitle('newTab', t('tabs.newTab'));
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
  const menuTab = menuFor === undefined ? undefined : tabs.find((tab) => tab.id === menuFor);
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-1)', overflow: 'hidden', position: 'relative' }}
    >
      <div role="tablist" aria-label={t('tabs.openRequests')} style={{ display: 'contents' }}>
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
            style={{ order: index * 2, display: 'flex', fontStyle: tab.preview ? 'italic' : 'normal' }}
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
                <span role="img" aria-label={t('tabs.unsaved')}>
                  {' '}
                  ●
                </span>
              ) : null}
              {tab.conflict ? (
                <span role="img" aria-label={t('tabs.conflict')}>
                  {' '}
                  ⚠
                </span>
              ) : null}
            </button>
          </div>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <button
          key={`close-${tab.id}`}
          type="button"
          aria-label={t('tabs.closeTab', { title: tab.title })}
          style={{ order: index * 2 + 1 }}
          onClick={() => {
            onClose(tab.id);
          }}
        >
          ×
        </button>
      ))}
      <button
        type="button"
        aria-label={t('tabs.newTab')}
        title={newTitle}
        style={{ order: tabs.length * 2 }}
        onClick={onNew}
      >
        +
      </button>
      <div style={{ order: tabs.length * 2 + 1 }}>
        <MenuButton label={t('tabs.actions')} items={overflowItems}>
          ⋯
        </MenuButton>
      </div>
      {menuTab === undefined ? null : (
        <Menu
          label={t('tabs.tabMenu', { title: menuTab.title })}
          items={contextItems(menuTab.id)}
          onClose={() => {
            setMenuFor(undefined);
          }}
        />
      )}
    </div>
  );
}
