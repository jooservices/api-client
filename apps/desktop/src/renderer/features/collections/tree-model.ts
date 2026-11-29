import type { NodeView } from './api.js';

export interface Row {
  readonly node: NodeView;
  readonly depth: number;
  readonly hasChildren: boolean;
  readonly expanded: boolean;
}

export interface Target {
  readonly parentId: string | undefined;
  readonly index: number;
}

export type DropPosition = 'before' | 'after' | 'inside';
export type KeyMove = 'up' | 'down' | 'out' | 'in';

type Level = ReadonlyMap<string | undefined, NodeView[]>;

const levelOf = (index: Level, parentId: string | undefined): readonly NodeView[] => index.get(parentId) ?? [];

/** The children of every node (the collections under the key undefined), each level in its explicit order. */
export function childrenIndex(nodes: readonly NodeView[]): Map<string | undefined, NodeView[]> {
  const index = new Map<string | undefined, NodeView[]>();
  for (const node of nodes) {
    const level = index.get(node.parentId);
    if (level === undefined) index.set(node.parentId, [node]);
    else level.push(node);
  }
  for (const level of index.values()) level.sort((a, b) => a.position - b.position);
  return index;
}

/** The rows to show: expanded nodes list their children below them. One pass, so a big tree renders quickly. */
export function visibleRows(nodes: readonly NodeView[], expanded: ReadonlySet<string>): Row[] {
  const index = childrenIndex(nodes);
  const rows: Row[] = [];
  const walk = (parentId: string | undefined, depth: number): void => {
    for (const node of levelOf(index, parentId)) {
      const hasChildren = levelOf(index, node.id).length > 0;
      const open = hasChildren && expanded.has(node.id);
      rows.push({ node, depth, hasChildren, expanded: open });
      if (open) walk(node.id, depth + 1);
    }
  };
  walk(undefined, 0);
  return rows;
}

/** Every tag used by a collection, without duplicates (ignoring case) and in alphabetical order. */
export function allTags(nodes: readonly NodeView[]): string[] {
  const byKey = new Map<string, string>();
  for (const node of nodes) {
    if (node.kind !== 'collection') continue;
    for (const tag of node.tags) if (!byKey.has(tag.toLowerCase())) byKey.set(tag.toLowerCase(), tag);
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}

/**
 * The nodes left when the sidebar filters by tag: the collections that have every selected tag (ignoring case) with
 * everything below them. With no tag selected the nodes are returned as they are.
 */
export function filterByTags(nodes: readonly NodeView[], selected: readonly string[]): readonly NodeView[] {
  if (selected.length === 0) return nodes;
  const wanted = selected.map((tag) => tag.toLowerCase());
  const keep = new Set(
    nodes
      .filter((node) => node.parentId === undefined)
      .filter((node) => wanted.every((tag) => node.tags.some((own) => own.toLowerCase() === tag)))
      .map((node) => node.id),
  );
  const index = childrenIndex(nodes);
  const walk = (id: string): void => {
    for (const child of levelOf(index, id)) {
      keep.add(child.id);
      walk(child.id);
    }
  };
  for (const id of [...keep]) walk(id);
  return nodes.filter((node) => keep.has(node.id));
}

/** The ids of every node that has children, for "expand all". */
export function expandableIds(nodes: readonly NodeView[]): string[] {
  const parents = new Set<string>();
  for (const node of nodes) if (node.parentId !== undefined) parents.add(node.parentId);
  return [...parents];
}

const isContainer = (node: NodeView): boolean => node.kind !== 'request';

/** Where a dragged node lands when dropped before, after or inside the node under the pointer. */
export function dropTarget(
  nodes: readonly NodeView[],
  dragged: NodeView,
  over: NodeView,
  position: DropPosition,
): Target {
  const index = childrenIndex(nodes);
  if (position === 'inside' && isContainer(over)) {
    return inside(index, over.id);
  }
  const level = levelOf(index, over.parentId);
  const overIndex = level.findIndex((node) => node.id === over.id);
  const wanted = position === 'after' ? overIndex + 1 : overIndex;
  const draggedIndex = level.findIndex((node) => node.id === dragged.id);
  return { parentId: over.parentId, index: draggedIndex !== -1 && draggedIndex < wanted ? wanted - 1 : wanted };
}

const inside = (index: Level, id: string): Target => ({ parentId: id, index: levelOf(index, id).length });

function stepIn(index: Level, node: NodeView, at: number): Target | undefined {
  if (node.kind === 'collection') return undefined;
  const above = levelOf(index, node.parentId).slice(at - 1, at)[0];
  return above !== undefined && isContainer(above) ? inside(index, above.id) : undefined;
}

function stepOut(nodes: readonly NodeView[], index: Level, node: NodeView): Target | undefined {
  const parent = nodes.find((item) => item.id === node.parentId);
  if (parent?.kind !== 'folder') return undefined;
  const level = levelOf(index, parent.parentId);
  return { parentId: parent.parentId, index: level.findIndex((item) => item.id === parent.id) + 1 };
}

/**
 * The place a node goes with a keyboard move: up and down inside its level, out to the parent folder's level, in
 * into the folder above it. Undefined when the move is not possible.
 */
export function keyTarget(nodes: readonly NodeView[], node: NodeView, move: KeyMove): Target | undefined {
  const index = childrenIndex(nodes);
  const level = levelOf(index, node.parentId);
  const at = level.findIndex((item) => item.id === node.id);
  const within = (to: number): Target | undefined =>
    to >= 0 && to < level.length ? { parentId: node.parentId, index: to } : undefined;
  if (move === 'up') return within(at - 1);
  if (move === 'down') return within(at + 1);
  return move === 'in' ? stepIn(index, node, at) : stepOut(nodes, index, node);
}
