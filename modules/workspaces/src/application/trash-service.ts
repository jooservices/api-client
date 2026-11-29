import {
  DEFAULT_RETENTION_DAYS,
  WorkspaceError,
  childrenOf,
  isExpired,
  renumber,
  type TreeNode,
} from '../domain/index.js';
import type { ChangelogService } from './changelog-service.js';
import type { Clock, IdGenerator, NodeRepository, TrashItem, TrashRepository } from './ports.js';

export interface TrashDependencies {
  readonly nodes: NodeRepository;
  readonly trash: TrashRepository;
  readonly changelog: ChangelogService;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

export interface TrashEntry {
  readonly id: string;
  readonly name: string;
  readonly deletedAt: string;
  readonly deletedBy: string;
  readonly requestCount: number;
}

const entryOf = (item: TrashItem): TrashEntry => ({
  id: item.id,
  name: item.name,
  deletedAt: item.deletedAt,
  deletedBy: item.deletedBy,
  requestCount: item.states.filter((state) => state.node.kind === 'request').length,
});

/** Deleted collections: they wait in the trash until they are recovered, deleted for good or older than the retention. */
export class TrashService {
  public constructor(private readonly deps: TrashDependencies) {}

  /** Moves a collection with everything below it to the trash and closes the gap among the collections. */
  public trash(collectionId: string, author: string): TrashEntry {
    const node = this.deps.nodes.find(collectionId);
    if (node === undefined) throw new WorkspaceError('NOT_FOUND', 'The collection does not exist.');
    if (node.kind !== 'collection') throw new WorkspaceError('INVALID_PARENT', 'Only a collection goes to the trash.');
    const scope = { nodeIds: [collectionId], summary: `Deleted collection "${node.name}"` };
    return this.deps.changelog.track(scope, author, () => {
      const list = this.deps.nodes.list(node.workspaceId);
      const states = this.deps.changelog.statesOfRoot(list, collectionId);
      const item: TrashItem = {
        id: this.deps.ids.next(),
        workspaceId: node.workspaceId,
        collectionId,
        name: node.name,
        deletedAt: this.deps.clock.now().toISOString(),
        deletedBy: author,
        states: [...states.values()],
      };
      this.deps.trash.add(item);
      this.deps.nodes.delete(collectionId);
      const rest = childrenOf(list, undefined)
        .filter((sibling) => sibling.id !== collectionId)
        .map((sibling) => sibling.id);
      this.deps.nodes.place(renumber(rest, undefined));
      return entryOf(item);
    });
  }

  /** True when the element is a collection (which goes to the trash when it is deleted). */
  public isCollection(id: string): boolean {
    return this.deps.nodes.find(id)?.kind === 'collection';
  }

  /** The deleted collections of the workspace, newest first. */
  public list(workspaceId: string): TrashEntry[] {
    return this.deps.trash.list(workspaceId).map(entryOf);
  }

  /** Puts the collection back as the last collection of its workspace. */
  public recover(trashId: string, author: string): TreeNode {
    const item = this.deps.trash.find(trashId);
    if (item === undefined) throw new WorkspaceError('NOT_FOUND', 'The item is not in the trash.');
    const last = childrenOf(this.deps.nodes.list(item.workspaceId), undefined).length;
    const states = item.states.map((state) =>
      state.node.id === item.collectionId ? { ...state, node: { ...state.node, position: last } } : state,
    );
    const root = states.find((state) => state.node.id === item.collectionId);
    if (root === undefined) throw new WorkspaceError('NOT_FOUND', 'The trash item has no collection.');
    const scope = { workspaceId: item.workspaceId, summary: `Recovered collection "${item.name}"` };
    this.deps.changelog.track(scope, author, () => {
      this.deps.changelog.restore(states.map((after) => ({ id: after.node.id, before: undefined, after })));
      this.deps.trash.remove(trashId);
    });
    return root.node;
  }

  /** Deletes the item for good. */
  public deleteForever(trashId: string): void {
    if (this.deps.trash.find(trashId) === undefined) {
      throw new WorkspaceError('NOT_FOUND', 'The item is not in the trash.');
    }
    this.deps.trash.remove(trashId);
  }

  /** Deletes the items that have been in the trash longer than the retention period; returns how many. */
  public purge(retentionDays = DEFAULT_RETENTION_DAYS): number {
    const now = this.deps.clock.now();
    const expired = this.deps.trash.all().filter((item) => isExpired(item.deletedAt, now, retentionDays));
    for (const item of expired) this.deps.trash.remove(item.id);
    return expired.length;
  }
}
