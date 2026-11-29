import { VirtualList, useI18n } from '@api-client/ui';
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { expandAll, visibleRows, type TreeRow } from './tree.js';

/** "Expand all" opens at most this many containers. */
export const EXPAND_LIMIT = 2000;

const ROW_HEIGHT = 24;
const HEIGHT = 420;

type Parsed = { readonly ok: true; readonly root: unknown } | { readonly ok: false; readonly error: string };

function parse(text: string): Parsed {
  try {
    return { ok: true, root: JSON.parse(text) as unknown };
  } catch (error) {
    return { ok: false, error: String(error).replace(/^\w*Error: /, '') };
  }
}

export interface ResponseTreeProps {
  /** The JSON text of the body. */
  readonly text: string;
  /** Receives the JSONPath of a node when the user copies it. */
  readonly onCopyPath?: (path: string) => void;
}

interface RowProps {
  readonly row: TreeRow;
  readonly active: boolean;
  readonly onToggle: (row: TreeRow) => void;
  readonly onActive: (id: string) => void;
  readonly onCopy: (row: TreeRow) => void;
}

function Row({ row, active, onToggle, onActive, onCopy }: RowProps): ReactNode {
  const { t } = useI18n();
  const keys = (event: KeyboardEvent): void => {
    if (event.key === 'ArrowRight' && row.expandable && !row.expanded) onToggle(row);
    if (event.key === 'ArrowLeft' && row.expanded) onToggle(row);
  };
  return (
    <div
      role="treeitem"
      tabIndex={-1}
      aria-level={row.depth + 1}
      aria-expanded={row.expandable ? row.expanded : undefined}
      aria-selected={active}
      onMouseEnter={() => {
        onActive(row.id);
      }}
      onFocus={() => {
        onActive(row.id);
      }}
      onKeyDown={keys}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-2)',
        paddingLeft: row.depth * 16,
        height: ROW_HEIGHT,
        fontFamily: 'var(--font-mono, monospace)',
      }}
    >
      {row.expandable ? (
        <button
          type="button"
          aria-label={
            row.expanded ? t('collections.collapse', { name: row.label }) : t('collections.expand', { name: row.label })
          }
          onClick={() => {
            onToggle(row);
          }}
        >
          {row.expanded ? '▾' : '▸'}
        </button>
      ) : (
        <span aria-hidden="true" style={{ display: 'inline-block', width: 22 }} />
      )}
      <span>{row.label}</span>
      <span title={row.kind}>
        {row.summary} <small>{row.kind}</small>
      </span>
      <button
        type="button"
        aria-label={t('tree.copyPathOf', { label: row.label })}
        style={{ opacity: active ? 1 : 0 }}
        onClick={() => {
          onCopy(row);
        }}
      >
        {t('tree.copyPath')}
      </button>
    </div>
  );
}

/**
 * A collapsible tree of a JSON body. Only the nodes that are expanded produce rows and only the rows in view are drawn,
 * so a very large response opens at once. Each node shows its type and size and can copy its JSONPath.
 */
export function ResponseTree({ text, onCopyPath }: ResponseTreeProps): ReactNode {
  const { t, formatNumber } = useI18n();
  const parsed = useMemo(() => parse(text), [text]);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set(['$']));
  const [truncated, setTruncated] = useState(false);
  const [active, setActive] = useState('');
  const [copied, setCopied] = useState('');
  const rows = useMemo(() => (parsed.ok ? visibleRows(parsed.root, expanded) : []), [parsed, expanded]);
  if (!parsed.ok) return <p role="alert">{t('tree.invalidJson', { error: parsed.error })}</p>;
  const toggle = (row: TreeRow): void => {
    const next = new Set(expanded);
    if (next.has(row.id)) next.delete(row.id);
    else next.add(row.id);
    setExpanded(next);
  };
  const copy = (row: TreeRow): void => {
    void navigator.clipboard.writeText(row.id);
    setCopied(row.id);
    onCopyPath?.(row.id);
  };
  return (
    <div>
      <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
        <button
          type="button"
          onClick={() => {
            const all = expandAll(parsed.root, EXPAND_LIMIT);
            setExpanded(all.ids);
            setTruncated(all.truncated);
          }}
        >
          {t('collections.expandAll')}
        </button>
        <button
          type="button"
          onClick={() => {
            setExpanded(new Set());
            setTruncated(false);
          }}
        >
          {t('collections.collapseAll')}
        </button>
      </div>
      {truncated ? <p aria-live="polite">{t('tree.truncated', { limit: formatNumber(EXPAND_LIMIT) })}</p> : null}
      <VirtualList
        label={t('tree.title')}
        role="tree"
        items={rows}
        rowHeight={ROW_HEIGHT}
        height={HEIGHT}
        rowKey={(row) => row.id}
        renderRow={(row) => (
          <Row row={row} active={active === row.id} onToggle={toggle} onActive={setActive} onCopy={copy} />
        )}
      />
      <p aria-live="polite">{copied === '' ? '' : t('tree.copied', { path: copied })}</p>
    </div>
  );
}
