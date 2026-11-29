import { jsonPathOf, type PathSegment } from '@api-client/requests';

export type NodeKind = 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';

export interface TreeRow {
  /** The JSONPath of the node, which is unique in the document. */
  readonly id: string;
  readonly depth: number;
  readonly segments: readonly PathSegment[];
  readonly label: string;
  readonly kind: NodeKind;
  /** How many children an object or an array has. */
  readonly count: number;
  readonly summary: string;
  readonly expandable: boolean;
  readonly expanded: boolean;
}

const MAX_TEXT = 80;

export function kindOf(value: unknown): NodeKind {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  if (typeof value === 'string') return 'string';
  return typeof value === 'number' ? 'number' : 'boolean';
}

const childrenOf = (value: unknown): readonly (readonly [PathSegment, unknown])[] => {
  const kind = kindOf(value);
  if (kind === 'array') return (value as unknown[]).map((item, index) => [index, item] as const);
  return kind === 'object' ? Object.entries(value as Record<string, unknown>) : [];
};

/** What a node shows after its key: the size of a container or the value of a scalar. */
function summaryOf(kind: NodeKind, value: unknown, count: number): string {
  if (kind === 'object') return `{${String(count)}}`;
  if (kind === 'array') return `[${String(count)}]`;
  if (kind === 'string') {
    const text = value as string;
    return JSON.stringify(text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text);
  }
  return String(value);
}

function rowOf(
  segments: readonly PathSegment[],
  value: unknown,
  depth: number,
  expanded: ReadonlySet<string>,
): TreeRow {
  const kind = kindOf(value);
  const count = childrenOf(value).length;
  const id = jsonPathOf(segments);
  const last = segments.at(-1);
  return {
    id,
    depth,
    segments,
    label: last === undefined ? '$' : String(last),
    kind,
    count,
    summary: summaryOf(kind, value, count),
    expandable: count > 0,
    expanded: count > 0 && expanded.has(id),
  };
}

/** The rows in view: children are produced only for the nodes that are expanded, so a huge document opens at once. */
export function visibleRows(root: unknown, expanded: ReadonlySet<string>): TreeRow[] {
  const rows: TreeRow[] = [];
  const walk = (segments: readonly PathSegment[], value: unknown, depth: number): void => {
    const row = rowOf(segments, value, depth, expanded);
    rows.push(row);
    if (!row.expanded) return;
    for (const [key, child] of childrenOf(value)) walk([...segments, key], child, depth + 1);
  };
  walk([], root, 0);
  return rows;
}

export interface Expansion {
  readonly ids: ReadonlySet<string>;
  /** True when the document has more containers than the limit, so some stay collapsed. */
  readonly truncated: boolean;
}

/** Every container, breadth first, up to a limit so that "Expand all" cannot freeze the window on a huge document. */
export function expandAll(root: unknown, limit: number): Expansion {
  const ids = new Set<string>();
  const queue: (readonly [readonly PathSegment[], unknown])[] = [[[], root]];
  // The queue grows while it is read: the array iterator follows it.
  for (const [segments, value] of queue) {
    const children = childrenOf(value);
    if (children.length === 0) continue;
    if (ids.size >= limit) return { ids, truncated: true };
    ids.add(jsonPathOf(segments));
    for (const [key, child] of children) {
      if (childrenOf(child).length > 0) queue.push([[...segments, key], child]);
    }
  }
  return { ids, truncated: false };
}
