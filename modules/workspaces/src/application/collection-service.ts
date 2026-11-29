import {
  MAX_NAME_LENGTH,
  WorkspaceError,
  childrenOf,
  cleanNodeName,
  copyName,
  descendantsOf,
  isCollectionStatus,
  mayHold,
  normaliseTags,
  planMove,
  renumber,
  sortedIds,
  type NodeKind,
  type SortBy,
  type TreeNode,
} from '../domain/index.js';
import type { ActivityLog, Clock, IdGenerator, NodeRepository } from './ports.js';

export interface CollectionDependencies {
  readonly nodes: NodeRepository;
  readonly activity: ActivityLog;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface CollectionOverview {
  readonly node: TreeNode;
  readonly requestCount: number;
  readonly folderCount: number;
  /** Runs arrive with the runner (P06). */
  readonly recentRuns: readonly string[];
}

const DEFAULT_STATUS = 'draft';

/** The use cases of the tree of collections, folders and requests of a workspace. */
export class CollectionService {
  public constructor(private readonly deps: CollectionDependencies) {}

  /** Every node of the workspace; the order of a level is the `position` of its nodes. */
  public tree(workspaceId: string): TreeNode[] {
    return this.deps.nodes.list(workspaceId);
  }

  public createCollection(workspaceId: string, name: string): TreeNode {
    const nodes = this.deps.nodes.list(workspaceId);
    return this.add(workspaceId, undefined, 'collection', name, nodes);
  }

  public addFolder(parentId: string, name: string): TreeNode {
    return this.addTo(parentId, 'folder', name);
  }

  /** Adds an empty request node; its content is saved by the request stories. */
  public addRequest(parentId: string, name: string, method = 'GET'): TreeNode {
    return this.addTo(parentId, 'request', name, { method, protocol: 'http' });
  }

  public rename(id: string, name: string): TreeNode {
    const node = this.require(id);
    return this.save({ ...node, name: cleanNodeName(name, MAX_NAME_LENGTH) });
  }

  public setDescription(id: string, description: string): TreeNode {
    return this.save({ ...this.require(id), description });
  }

  /** Replaces the tags of a collection (normalised: trimmed, without duplicates). */
  public setTags(id: string, tags: readonly string[]): TreeNode {
    return this.save({ ...this.requireCollection(id), tags: normaliseTags(tags) });
  }

  /** Sets the status of a collection: draft, in-review, stable or deprecated. */
  public setStatus(id: string, status: string): TreeNode {
    if (!isCollectionStatus(status)) {
      throw new WorkspaceError('INVALID_STATUS', 'The status is not one of the known values.');
    }
    return this.save({ ...this.requireCollection(id), status });
  }

  /** Deletes the node with everything below it and closes the gap in its level. */
  public remove(id: string): void {
    const node = this.require(id);
    const nodes = this.deps.nodes.list(node.workspaceId);
    this.deps.nodes.delete(id);
    const rest = childrenOf(nodes, node.parentId)
      .filter((sibling) => sibling.id !== id)
      .map((sibling) => sibling.id);
    this.deps.nodes.place(renumber(rest, node.parentId));
    this.log(node.workspaceId, `Deleted ${node.kind} "${node.name}"`);
  }

  /** Copies the node with everything below it, right after the original. */
  public duplicate(id: string): TreeNode {
    const node = this.require(id);
    const nodes = this.deps.nodes.list(node.workspaceId);
    const siblings = childrenOf(nodes, node.parentId);
    const taken = (candidate: string): boolean => siblings.some((sibling) => sibling.name === candidate);
    const root = this.copyOf(node, node.parentId, copyName(node.name, taken));
    const ids = new Map<string, string>([[node.id, root.id]]);
    const copies = descendantsOf(nodes, id).map((below) => {
      const copy = this.copyOf(below, ids.get(String(below.parentId)), below.name);
      ids.set(below.id, copy.id);
      return copy;
    });
    for (const copy of [root, ...copies]) this.deps.nodes.insert(copy);
    const order = siblings.map((sibling) => sibling.id);
    order.splice(node.position + 1, 0, root.id);
    this.deps.nodes.place(renumber(order, node.parentId));
    this.log(node.workspaceId, `Duplicated ${node.kind} "${node.name}"`);
    return this.require(root.id);
  }

  /** Moves the node under the parent at the index; ids stay the same, so links to the node keep working. */
  public move(id: string, parentId: string | undefined, index: number): void {
    const node = this.require(id);
    const placements = planMove(this.deps.nodes.list(node.workspaceId), id, parentId, index);
    this.deps.nodes.place(placements);
  }

  /** Reorders the children of the node (the collections when `parentId` is undefined). */
  public sortChildren(workspaceId: string, parentId: string | undefined, by: SortBy): void {
    const children = childrenOf(this.deps.nodes.list(workspaceId), parentId);
    this.deps.nodes.place(renumber(sortedIds(children, by), parentId));
  }

  public overview(id: string): CollectionOverview {
    const node = this.require(id);
    const below = descendantsOf(this.deps.nodes.list(node.workspaceId), id);
    return {
      node,
      requestCount: below.filter((item) => item.kind === 'request').length,
      folderCount: below.filter((item) => item.kind === 'folder').length,
      recentRuns: [],
    };
  }

  private addTo(parentId: string, kind: NodeKind, name: string, extra: Partial<TreeNode> = {}): TreeNode {
    const parent = this.require(parentId);
    if (!mayHold(parent, kind)) throw new WorkspaceError('INVALID_PARENT', 'The target cannot hold this item.');
    return this.add(parent.workspaceId, parentId, kind, name, this.deps.nodes.list(parent.workspaceId), extra);
  }

  private add(
    workspaceId: string,
    parentId: string | undefined,
    kind: NodeKind,
    name: string,
    nodes: readonly TreeNode[],
    extra: Partial<TreeNode> = {},
  ): TreeNode {
    const now = this.now();
    const node: TreeNode = {
      id: this.deps.ids.next(),
      workspaceId,
      parentId,
      kind,
      name: cleanNodeName(name, MAX_NAME_LENGTH),
      position: childrenOf(nodes, parentId).length,
      description: '',
      tags: [],
      status: DEFAULT_STATUS,
      method: undefined,
      protocol: undefined,
      createdAt: now,
      modifiedAt: now,
      ...extra,
    };
    this.deps.nodes.insert(node);
    this.log(workspaceId, `Created ${kind} "${node.name}"`);
    return node;
  }

  private copyOf(node: TreeNode, parentId: string | undefined, name: string): TreeNode {
    const now = this.now();
    return { ...node, id: this.deps.ids.next(), parentId, name, createdAt: now, modifiedAt: now };
  }

  private save(node: TreeNode): TreeNode {
    const saved = { ...node, modifiedAt: this.now() };
    this.deps.nodes.update(saved);
    return saved;
  }

  private requireCollection(id: string): TreeNode {
    const node = this.require(id);
    if (node.kind !== 'collection')
      throw new WorkspaceError('INVALID_KIND', 'Only a collection has tags and a status.');
    return node;
  }

  private require(id: string): TreeNode {
    const node = this.deps.nodes.find(id);
    if (node === undefined) throw new WorkspaceError('NOT_FOUND', 'The item does not exist.');
    return node;
  }

  private now(): string {
    return this.deps.clock.now().toISOString();
  }

  private log(workspaceId: string, text: string): void {
    this.deps.activity.record(workspaceId, text, this.now());
  }
}
