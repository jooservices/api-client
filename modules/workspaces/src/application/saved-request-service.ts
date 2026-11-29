import {
  MAX_NAME_LENGTH,
  WorkspaceError,
  childrenOf,
  cleanNodeName,
  copyName,
  descendantsOf,
  isWithin,
  mayHold,
  renumber,
  type Example,
  type TreeNode,
} from '../domain/index.js';
import type {
  ActivityLog,
  Clock,
  ExampleRepository,
  IdGenerator,
  NodeRepository,
  RequestContentRepository,
} from './ports.js';

export interface SavedRequestDependencies {
  readonly nodes: NodeRepository;
  readonly contents: RequestContentRepository;
  readonly examples: ExampleRepository;
  readonly activity: ActivityLog;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface SaveRequestInput {
  readonly parentId: string;
  readonly name: string;
  readonly description: string;
  readonly method: string;
  readonly content: string;
  readonly createdBy: string;
}

export interface UpdateRequestInput {
  readonly name: string;
  readonly method: string;
  readonly content: string;
}

export interface SavedRequest {
  readonly node: TreeNode;
  /** Undefined for a request that was only added to the tree and never saved with content. */
  readonly content: string | undefined;
  readonly createdBy: string | undefined;
}

/** What a delete returns so that it can be undone. */
export interface RemovedItem {
  readonly token: string;
  readonly id: string;
  readonly name: string;
}

interface StoredContent {
  readonly content: string;
  readonly createdBy: string;
}

interface Removal {
  readonly nodes: readonly TreeNode[];
  readonly contents: ReadonlyMap<string, StoredContent>;
  readonly examples: readonly Example[];
}

const UNDO_LIMIT = 20;

/** Saving requests into the tree, copying and pasting elements, and deleting with undo. */
export class SavedRequestService {
  private readonly removals = new Map<string, Removal>();

  public constructor(private readonly deps: SavedRequestDependencies) {}

  /** Creates a request in a collection or folder and stores its content. */
  public save(input: SaveRequestInput): TreeNode {
    const parent = this.require(input.parentId);
    if (!mayHold(parent, 'request')) throw new WorkspaceError('INVALID_PARENT', 'The target cannot hold a request.');
    const now = this.now();
    const node: TreeNode = {
      id: this.deps.ids.next(),
      workspaceId: parent.workspaceId,
      parentId: parent.id,
      kind: 'request',
      name: cleanNodeName(input.name, MAX_NAME_LENGTH),
      position: childrenOf(this.deps.nodes.list(parent.workspaceId), parent.id).length,
      description: input.description,
      tags: [],
      status: 'draft',
      method: input.method,
      protocol: 'http',
      createdAt: now,
      modifiedAt: now,
    };
    this.deps.nodes.insert(node);
    this.deps.contents.save(node.id, input.content, input.createdBy);
    this.log(node.workspaceId, `Saved request "${node.name}"`);
    return node;
  }

  /** Saves the edits of a request that is already in the tree. */
  public update(id: string, input: UpdateRequestInput): TreeNode {
    const node = this.requireRequest(id);
    const saved = {
      ...node,
      name: cleanNodeName(input.name, MAX_NAME_LENGTH),
      method: input.method,
      modifiedAt: this.now(),
    };
    this.deps.nodes.update(saved);
    this.deps.contents.save(id, input.content, this.deps.contents.find(id)?.createdBy ?? '');
    return saved;
  }

  public read(id: string): SavedRequest {
    const node = this.requireRequest(id);
    const stored = this.deps.contents.find(id);
    return { node, content: stored?.content, createdBy: stored?.createdBy };
  }

  /**
   * Copies the elements with everything below them to the end of the target (Paste, Paste as copy, Ctrl/Cmd+drag). A
   * name that is free is kept unless `asCopy` is set; a taken name becomes "Name copy".
   */
  public copy(ids: readonly string[], targetParentId: string, asCopy: boolean): TreeNode[] {
    const target = this.require(targetParentId);
    const sources = ids.map((id) => this.require(id));
    for (const source of sources) this.checkCopy(source, target);
    return sources.map((source) => this.copyOne(source, target, asCopy));
  }

  /** Deletes the element with everything below it, closes the gap and remembers it for `undo`. */
  public remove(id: string): RemovedItem {
    const node = this.require(id);
    const nodes = this.deps.nodes.list(node.workspaceId);
    const subtree = [node, ...descendantsOf(nodes, id)];
    const contents = new Map<string, StoredContent>();
    for (const item of subtree) {
      const stored = this.deps.contents.find(item.id);
      if (stored !== undefined) contents.set(item.id, stored);
    }
    const examples = this.deps.examples.listForMany(subtree.map((item) => item.id));
    this.deps.nodes.delete(id);
    const rest = childrenOf(nodes, node.parentId)
      .filter((sibling) => sibling.id !== id)
      .map((sibling) => sibling.id);
    this.deps.nodes.place(renumber(rest, node.parentId));
    const token = this.deps.ids.next();
    this.removals.set(token, { nodes: subtree, contents, examples });
    for (const oldest of [...this.removals.keys()].slice(0, Math.max(0, this.removals.size - UNDO_LIMIT))) {
      this.removals.delete(oldest);
    }
    this.log(node.workspaceId, `Deleted ${node.kind} "${node.name}"`);
    return { token, id, name: node.name };
  }

  /** Puts a deleted element back where it was, with the same ids, order and content. */
  public undo(token: string): TreeNode {
    const removal = this.removals.get(token);
    const root = removal?.nodes[0];
    if (removal === undefined || root === undefined) throw new WorkspaceError('NOT_FOUND', 'There is nothing to undo.');
    if (root.parentId !== undefined && this.deps.nodes.find(root.parentId) === undefined) {
      throw new WorkspaceError('NOT_FOUND', 'The place of the deleted item no longer exists.');
    }
    for (const node of removal.nodes) this.deps.nodes.insert(node);
    const siblings = childrenOf(this.deps.nodes.list(root.workspaceId), root.parentId)
      .filter((sibling) => sibling.id !== root.id)
      .map((sibling) => sibling.id);
    siblings.splice(Math.min(root.position, siblings.length), 0, root.id);
    this.deps.nodes.place(renumber(siblings, root.parentId));
    for (const [nodeId, stored] of removal.contents) this.deps.contents.save(nodeId, stored.content, stored.createdBy);
    for (const example of removal.examples) this.deps.examples.insert(example);
    this.removals.delete(token);
    this.log(root.workspaceId, `Restored ${root.kind} "${root.name}"`);
    return this.require(root.id);
  }

  private checkCopy(source: TreeNode, target: TreeNode): void {
    if (!mayHold(target, source.kind)) throw new WorkspaceError('INVALID_PARENT', 'The target cannot hold this item.');
    if (isWithin(this.deps.nodes.list(source.workspaceId), source.id, target.id)) {
      throw new WorkspaceError('CYCLE', 'An item cannot be copied into itself.');
    }
  }

  private copyOne(source: TreeNode, target: TreeNode, asCopy: boolean): TreeNode {
    const siblings = childrenOf(this.deps.nodes.list(target.workspaceId), target.id);
    const taken = (candidate: string): boolean => siblings.some((sibling) => sibling.name === candidate);
    const name = asCopy || taken(source.name) ? copyName(source.name, taken) : source.name;
    const below = descendantsOf(this.deps.nodes.list(source.workspaceId), source.id);
    const now = this.now();
    const ids = new Map<string, string>();
    const root = this.copyNode(
      source,
      { id: target.id, workspaceId: target.workspaceId },
      ids,
      name,
      siblings.length,
      now,
    );
    for (const item of below) {
      this.copyNode(item, { id: target.id, workspaceId: target.workspaceId }, ids, item.name, item.position, now);
    }
    this.log(target.workspaceId, `Pasted ${source.kind} "${name}"`);
    return root;
  }

  private copyNode(
    source: TreeNode,
    target: { readonly id: string; readonly workspaceId: string },
    ids: Map<string, string>,
    name: string,
    position: number,
    now: string,
  ): TreeNode {
    const id = this.deps.ids.next();
    ids.set(source.id, id);
    // The copied root has the target as parent; below it every node's parent was copied before it.
    const parentId = ids.get(String(source.parentId));
    const node: TreeNode = {
      ...source,
      id,
      workspaceId: target.workspaceId,
      parentId: parentId ?? target.id,
      name,
      position,
      createdAt: now,
      modifiedAt: now,
    };
    this.deps.nodes.insert(node);
    const stored = this.deps.contents.find(source.id);
    if (stored !== undefined) this.deps.contents.save(id, stored.content, stored.createdBy);
    for (const example of this.deps.examples.listFor(source.id)) {
      this.deps.examples.insert({
        ...example,
        id: this.deps.ids.next(),
        requestId: id,
        createdAt: now,
        modifiedAt: now,
      });
    }
    return node;
  }

  private require(id: string): TreeNode {
    const node = this.deps.nodes.find(id);
    if (node === undefined) throw new WorkspaceError('NOT_FOUND', 'The item does not exist.');
    return node;
  }

  private requireRequest(id: string): TreeNode {
    const node = this.require(id);
    if (node.kind !== 'request') throw new WorkspaceError('INVALID_PARENT', 'The item is not a request.');
    return node;
  }

  private now(): string {
    return this.deps.clock.now().toISOString();
  }

  private log(workspaceId: string, text: string): void {
    this.deps.activity.record(workspaceId, text, this.now());
  }
}
