import { Menu, MenuButton, TagChip, Toast, VirtualList, methodColor, useI18n, type MenuItem } from '@api-client/ui';
import { useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { statusLabel } from '../../../shared/collection-channels.js';
import type { NodeView } from './api.js';
import { useCopyAsCurl, type CurlSource } from './copy-as-curl.js';
import {
  allTags,
  dropTarget,
  filterByTags,
  keyTarget,
  visibleRows,
  type DropPosition,
  type KeyMove,
  type Row,
} from './tree-model.js';
import type { CollectionsActions, CollectionsState } from './use-collections.js';

const ROW_HEIGHT = 24;
const HEIGHT = 480;

const KEY_MOVES: Readonly<Record<string, KeyMove>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'out',
  ArrowRight: 'in',
};

function rowMenu(
  node: NodeView,
  actions: CollectionsActions,
  hasClipboard: boolean,
  close: () => void,
  copyAsCurl: ((node: NodeView) => void) | undefined,
): MenuItem[] {
  const item = (label: string, run: () => void): MenuItem => ({
    label,
    onSelect: () => {
      close();
      run();
    },
  });
  const container = node.kind !== 'request';
  return [
    ...(container ? [item('Add request', () => void actions.add(node.id, 'request'))] : []),
    ...(container ? [item('Add folder', () => void actions.add(node.id, 'folder'))] : []),
    item('Rename', () => {
      actions.startRename(node.id);
    }),
    item('Copy', () => {
      actions.copy(node.id);
    }),
    ...(container
      ? hasClipboard
        ? [
            item('Paste', () => void actions.paste(node.id, false)),
            item('Paste as copy', () => void actions.paste(node.id, true)),
          ]
        : [
            { label: 'Paste', disabled: true as const },
            { label: 'Paste as copy', disabled: true as const },
          ]
      : []),
    item('Duplicate', () => void actions.duplicate(node.id)),
    ...(copyAsCurl === undefined || container
      ? []
      : [
          item('Copy as cURL', () => {
            copyAsCurl(node);
          }),
        ]),
    item('Delete', () => void actions.remove(node.id)),
  ];
}

/** Focuses the inline name field and selects its text; React calls it with null when the field goes away. */
function focusAndSelect(input: HTMLInputElement | null): void {
  if (input === null) return;
  input.focus();
  input.select();
}

function NameCell({
  node,
  renaming,
  actions,
}: {
  node: NodeView;
  renaming: boolean;
  actions: CollectionsActions;
}): ReactNode {
  const { t } = useI18n();
  if (!renaming) return <span>{node.name}</span>;
  return (
    <input
      aria-label={t('collections.nameOf', { name: node.name })}
      defaultValue={node.name}
      ref={focusAndSelect}
      onClick={(event) => {
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') void actions.rename(node.id, event.currentTarget.value);
        if (event.key === 'Escape') actions.cancelRename();
      }}
      onBlur={(event) => {
        void actions.rename(node.id, event.currentTarget.value);
      }}
    />
  );
}

/** The status and the tags of a collection, shown after its name in the sidebar. */
function CollectionBadges({ node }: { readonly node: NodeView }): ReactNode {
  return (
    <>
      <span data-status={node.status} style={{ fontSize: 11 }}>
        {statusLabel(node.status)}
      </span>
      {node.tags.map((tag) => (
        <TagChip key={tag} tag={tag} />
      ))}
    </>
  );
}

/** The tags of the workspace as toggle buttons: the sidebar shows the collections that have every pressed tag. */
function TagFilter({
  tags,
  selected,
  actions,
}: {
  readonly tags: readonly string[];
  readonly selected: readonly string[];
  readonly actions: CollectionsActions;
}): ReactNode {
  const { t } = useI18n();
  if (tags.length === 0) return null;
  const pressed = (tag: string): boolean => selected.some((own) => own.toLowerCase() === tag.toLowerCase());
  return (
    <div role="group" aria-label={t('collections.filterByTag')}>
      {tags.map((tag) => (
        <button
          key={tag}
          type="button"
          aria-pressed={pressed(tag)}
          onClick={() => {
            actions.toggleTagFilter(tag);
          }}
        >
          {tag}
        </button>
      ))}
      {selected.length === 0 ? null : (
        <button type="button" onClick={actions.clearTagFilter}>
          {t('collections.clearFilter')}
        </button>
      )}
    </div>
  );
}

interface RowProps {
  readonly row: Row;
  readonly state: CollectionsState;
  readonly actions: CollectionsActions;
  readonly focusable: boolean;
  readonly onDragStart: (node: NodeView) => void;
  readonly onMenu: (node: NodeView) => void;
  readonly onDrop: (over: NodeView, position: DropPosition, copy: boolean) => void;
  readonly onKey: (event: KeyboardEvent, row: Row) => void;
  readonly onOpenRequest: (node: NodeView) => void;
}

const positionOf = (event: DragEvent<HTMLElement>, container: boolean): DropPosition => {
  const box = event.currentTarget.getBoundingClientRect();
  const fraction = (event.clientY - box.top) / box.height;
  if (container && fraction > 0.25 && fraction < 0.75) return 'inside';
  return fraction < 0.5 ? 'before' : 'after';
};

function TreeRow({
  row,
  state,
  actions,
  focusable,
  onDragStart,
  onMenu,
  onDrop,
  onKey,
  onOpenRequest,
}: RowProps): ReactNode {
  const { t } = useI18n();
  const { node } = row;
  const container = node.kind !== 'request';
  return (
    <div
      role="treeitem"
      aria-level={row.depth + 1}
      aria-selected={state.selectedId === node.id}
      aria-expanded={row.hasChildren ? row.expanded : undefined}
      tabIndex={focusable ? 0 : -1}
      data-node-id={node.id}
      data-kind={node.kind}
      draggable
      style={{
        paddingLeft: row.depth * 16,
        display: 'flex',
        gap: 'var(--space-2)',
        alignItems: 'center',
        height: ROW_HEIGHT,
      }}
      onClick={() => {
        void actions.select(node.id);
        if (node.kind === 'request') onOpenRequest(node);
      }}
      onDoubleClick={() => {
        if (row.hasChildren) actions.toggle(node.id);
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        onMenu(node);
      }}
      onDragStart={(event) => {
        onDragStart(node);
        event.dataTransfer.effectAllowed = 'copyMove';
        event.dataTransfer.setData('text/plain', node.id);
      }}
      onDragOver={(event) => {
        event.preventDefault();
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop(node, positionOf(event, container), event.ctrlKey || event.metaKey);
      }}
      onKeyDown={(event) => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault();
          onMenu(node);
          return;
        }
        onKey(event, row);
      }}
    >
      {row.hasChildren ? (
        <button
          type="button"
          tabIndex={-1}
          aria-label={
            row.expanded ? t('collections.collapse', { name: node.name }) : t('collections.expand', { name: node.name })
          }
          onClick={(event) => {
            event.stopPropagation();
            actions.toggle(node.id);
          }}
        >
          {row.expanded ? '▾' : '▸'}
        </button>
      ) : (
        <span aria-hidden="true" style={{ width: 20 }} />
      )}
      {node.kind === 'request' ? (
        <>
          <span
            data-method={node.method}
            style={{ color: methodColor(String(node.method)), fontWeight: 600, fontSize: 11 }}
          >
            {node.method}
          </span>
          <span aria-hidden="true" title={node.protocol}>
            ⇄
          </span>
        </>
      ) : (
        <span aria-hidden="true">{node.kind === 'collection' ? '▣' : '▤'}</span>
      )}
      <NameCell node={node} renaming={state.renamingId === node.id} actions={actions} />
      {node.kind === 'collection' ? <CollectionBadges node={node} /> : null}
    </div>
  );
}

interface KeyContext {
  readonly state: CollectionsState;
  readonly actions: CollectionsActions;
  readonly focusIndex: number;
  readonly focusRow: (index: number) => void;
  readonly onOpenRequest: (node: NodeView) => void;
}

/** Ctrl/Cmd+C copies the node; Ctrl/Cmd+V pastes the clipboard into it (into its parent for a request). */
function handleClipboardKey(
  event: KeyboardEvent,
  node: NodeView,
  state: CollectionsState,
  actions: CollectionsActions,
): boolean {
  if (!event.ctrlKey && !event.metaKey) return false;
  if (event.key === 'c') {
    actions.copy(node.id);
    return true;
  }
  if (event.key !== 'v') return false;
  if (state.clipboard.length > 0) void actions.paste(node.kind === 'request' ? String(node.parentId) : node.id, false);
  return true;
}

/** Alt + arrow moves the node; the arrows alone move the focus and open or close levels; F2, Delete and Enter act. */
function handleKey(event: KeyboardEvent, row: Row, context: KeyContext): boolean {
  const { state, actions, focusIndex, focusRow, onOpenRequest } = context;
  const { node } = row;
  const move = KEY_MOVES[event.key];
  if (event.altKey && move !== undefined) {
    const target = keyTarget(state.nodes, node, move);
    if (target !== undefined) void actions.move(node.id, target);
    return true;
  }
  if (handleClipboardKey(event, node, state, actions)) return true;
  const commands: Readonly<Record<string, () => void>> = {
    ArrowDown: () => {
      focusRow(focusIndex + 1);
    },
    ArrowUp: () => {
      focusRow(focusIndex - 1);
    },
    ArrowRight: () => {
      if (row.hasChildren && !row.expanded) actions.toggle(node.id);
    },
    ArrowLeft: () => {
      if (row.expanded) actions.toggle(node.id);
    },
    F2: () => {
      actions.startRename(node.id);
    },
    Delete: () => void actions.remove(node.id),
    Enter: () => {
      void actions.select(node.id);
      if (node.kind === 'request') onOpenRequest(node);
    },
  };
  const command = commands[event.key];
  command?.();
  return command !== undefined;
}

/** The note after a delete: it offers Undo for 8 seconds. */
function UndoNote({
  undo,
  actions,
}: {
  readonly undo: { readonly token: string; readonly name: string };
  readonly actions: CollectionsActions;
}): ReactNode {
  const { t } = useI18n();
  return (
    <Toast
      message={t('collections.deletedToast', { name: undo.name })}
      actionLabel={t('action.undo')}
      onAction={() => void actions.undoDelete(undo.token)}
      onDismiss={actions.dismissUndo}
    />
  );
}

export interface CollectionsTreeProps {
  readonly state: CollectionsState;
  readonly actions: CollectionsActions;
  /** Opening a request uses the preview tab of the window. */
  readonly onOpenRequest: (node: NodeView) => void;
  /** Reads a saved request as a cURL command; without it the context menu has no Copy as cURL. */
  readonly curlOf?: CurlSource | undefined;
}

/** The Collections sidebar: a virtualised tree with drag and drop, keyboard moves, sorting and a context menu. */
export function CollectionsTree({ state, actions, onOpenRequest, curlOf }: CollectionsTreeProps): ReactNode {
  const { t } = useI18n();
  const curl = useCopyAsCurl(curlOf);
  const rows = visibleRows(filterByTags(state.nodes, state.tagFilter), state.expanded);
  const dragging = useRef<NodeView | undefined>(undefined);
  const [focusedId, setFocusedId] = useState<string | undefined>(undefined);
  const [menuNode, setMenuNode] = useState<NodeView | undefined>(undefined);
  const focusIndex = Math.max(
    0,
    rows.findIndex((row) => row.node.id === (focusedId ?? state.selectedId)),
  );
  const focusRow = (index: number): void => {
    const clamped = Math.max(0, Math.min(index, rows.length - 1));
    rows.slice(clamped, clamped + 1).forEach((row) => {
      setFocusedId(row.node.id);
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>(`[data-node-id="${row.node.id}"]`)?.focus();
      });
    });
  };
  const onKey = (event: KeyboardEvent, row: Row): void => {
    if (handleKey(event, row, { state, actions, focusIndex, focusRow, onOpenRequest })) event.preventDefault();
  };
  const selected = state.nodes.find((node) => node.id === state.selectedId);
  const sortParent = selected !== undefined && selected.kind !== 'request' ? selected.id : undefined;
  const sortItems: MenuItem[] = [
    { label: 'Sort by name', onSelect: () => void actions.sort(sortParent, 'name') },
    { label: 'Sort by method', onSelect: () => void actions.sort(sortParent, 'method') },
  ];
  return (
    <div aria-label={t('collections.title')}>
      <div style={{ display: 'flex', gap: 'var(--space-1)' }}>
        <button type="button" onClick={() => void actions.createCollection()}>
          {t('collections.newCollection')}
        </button>
        <button type="button" onClick={actions.expandAll}>
          {t('collections.expandAll')}
        </button>
        <button type="button" onClick={actions.collapseAll}>
          {t('collections.collapseAll')}
        </button>
        <MenuButton label={t('collections.sort')} items={sortItems}>
          {t('collections.sort')}
        </MenuButton>
      </div>
      <TagFilter tags={allTags(state.nodes)} selected={state.tagFilter} actions={actions} />
      {state.message === '' ? null : <p role="alert">{state.message}</p>}
      {curl.note === '' ? null : <p role="status">{curl.note}</p>}
      {state.undo === undefined ? null : <UndoNote undo={state.undo} actions={actions} />}
      {rows.length === 0 ? (
        <p>{t('common.nothingHereYet')}</p>
      ) : (
        <VirtualList
          label={t('collections.treeLabel')}
          role="tree"
          items={rows}
          rowHeight={ROW_HEIGHT}
          height={HEIGHT}
          reveal={focusedId === undefined ? undefined : focusIndex}
          rowKey={(row) => row.node.id}
          renderRow={(row, index) => (
            <TreeRow
              row={row}
              state={state}
              actions={actions}
              focusable={index === focusIndex}
              onDragStart={(node) => {
                dragging.current = node;
              }}
              onOpenRequest={onOpenRequest}
              onKey={onKey}
              onMenu={setMenuNode}
              onDrop={(over, position, copy) => {
                const dragged = dragging.current;
                dragging.current = undefined;
                if (dragged === undefined || dragged.id === over.id) return;
                const target = dropTarget(state.nodes, dragged, over, position);
                if (!copy) void actions.move(dragged.id, target);
                else if (target.parentId !== undefined) void actions.copyInto(dragged.id, target.parentId);
              }}
            />
          )}
        />
      )}
      {menuNode === undefined ? null : (
        <Menu
          label={t('collections.actionsFor', { name: menuNode.name })}
          items={rowMenu(
            menuNode,
            actions,
            state.clipboard.length > 0,
            () => {
              setMenuNode(undefined);
            },
            curl.copy,
          )}
          onClose={() => {
            setMenuNode(undefined);
          }}
        />
      )}
    </div>
  );
}
