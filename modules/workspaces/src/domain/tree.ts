import { WorkspaceError } from './errors.js';

export type NodeKind = 'collection' | 'folder' | 'request';
export type SortBy = 'name' | 'method';

/** A collection, a folder or a request in the tree of a workspace; the tree is ordered explicitly by `position`. */
export interface TreeNode {
  readonly id: string;
  readonly workspaceId: string;
  /** Undefined for a collection, which is a root. */
  readonly parentId: string | undefined;
  readonly kind: NodeKind;
  readonly name: string;
  readonly position: number;
  readonly description: string;
  readonly tags: readonly string[];
  readonly status: string;
  /** HTTP method of a request node. */
  readonly method: string | undefined;
  /** Protocol of a request node, for the icon. */
  readonly protocol: string | undefined;
  readonly createdAt: string;
  readonly modifiedAt: string;
}

export interface Placement {
  readonly id: string;
  readonly parentId: string | undefined;
  readonly position: number;
}

/** The children of a node (the collections when `parentId` is undefined) in their explicit order. */
export function childrenOf(nodes: readonly TreeNode[], parentId: string | undefined): TreeNode[] {
  return nodes.filter((node) => node.parentId === parentId).sort((a, b) => a.position - b.position);
}

/** True when `candidateId` is `ancestorId` itself or lies anywhere below it. */
export function isWithin(nodes: readonly TreeNode[], ancestorId: string, candidateId: string): boolean {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (let id: string | undefined = candidateId; id !== undefined; id = byId.get(id)?.parentId) {
    if (id === ancestorId) return true;
  }
  return false;
}

/** The kinds a parent may hold: collections are roots; folders and requests live in collections and folders. */
export function mayHold(parent: TreeNode | undefined, kind: NodeKind): boolean {
  if (parent === undefined) return kind === 'collection';
  return parent.kind !== 'request' && kind !== 'collection';
}

const withPositions = (ids: readonly string[], parentId: string | undefined): Placement[] =>
  ids.map((id, position) => ({ id, parentId, position }));

const siblingIds = (nodes: readonly TreeNode[], parentId: string | undefined, except: string): string[] =>
  childrenOf(nodes, parentId)
    .filter((node) => node.id !== except)
    .map((node) => node.id);

/**
 * The placements that move `id` under `parentId` at `index`. Both the old and the new siblings are renumbered from 0,
 * so the order stays explicit and gap free. A node cannot move under itself or its own descendants.
 */
export function planMove(
  nodes: readonly TreeNode[],
  id: string,
  parentId: string | undefined,
  index: number,
): Placement[] {
  const moving = nodes.find((node) => node.id === id);
  if (moving === undefined) throw new WorkspaceError('NOT_FOUND', 'The item does not exist.');
  const parent = nodes.find((node) => node.id === parentId);
  if (parentId !== undefined && parent === undefined) {
    throw new WorkspaceError('NOT_FOUND', 'The target does not exist.');
  }
  if (!mayHold(parent, moving.kind)) throw new WorkspaceError('INVALID_PARENT', 'The target cannot hold this item.');
  if (parentId !== undefined && isWithin(nodes, id, parentId)) {
    throw new WorkspaceError('CYCLE', 'An item cannot be moved into itself.');
  }
  const target = siblingIds(nodes, parentId, id);
  target.splice(Math.max(0, Math.min(index, target.length)), 0, id);
  const placements = withPositions(target, parentId);
  if (moving.parentId === parentId) return placements;
  return [...placements, ...withPositions(siblingIds(nodes, moving.parentId, id), moving.parentId)];
}

/** The ids of the children in the given sort order; names ignore case and requests without a method come last. */
export function sortedIds(children: readonly TreeNode[], by: SortBy): string[] {
  const key = (node: TreeNode): string => (by === 'name' ? node.name : (node.method ?? '￿'));
  return [...children]
    .sort((a, b) => key(a).localeCompare(key(b), undefined, { sensitivity: 'base' }) || a.position - b.position)
    .map((node) => node.id);
}

/** The placements that renumber the given ids from 0 under the parent. */
export function renumber(ids: readonly string[], parentId: string | undefined): Placement[] {
  return withPositions(ids, parentId);
}

/** Every node below the node (not including it), parents before children. */
export function descendantsOf(nodes: readonly TreeNode[], id: string): TreeNode[] {
  const byParent = new Map<string | undefined, TreeNode[]>();
  for (const node of nodes) byParent.set(node.parentId, [...(byParent.get(node.parentId) ?? []), node]);
  const walk = (parent: string): TreeNode[] =>
    (byParent.get(parent) ?? []).sort((a, b) => a.position - b.position).flatMap((child) => [child, ...walk(child.id)]);
  return walk(id);
}

/** The trimmed name of an item of the tree, or an error naming what is wrong with it. */
export function cleanNodeName(name: string, maxLength: number): string {
  const trimmed = name.trim();
  if (trimmed === '') throw new WorkspaceError('NAME_REQUIRED', 'A name is required.');
  if (trimmed.length > maxLength) {
    throw new WorkspaceError('NAME_TOO_LONG', `A name has at most ${String(maxLength)} characters.`);
  }
  return trimmed;
}
