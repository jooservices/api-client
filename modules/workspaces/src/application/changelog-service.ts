import {
  WorkspaceError,
  diffStates,
  fieldChanges,
  rootsOf,
  subjectOf,
  summarise,
  undoChanges,
  type Change,
  type ElementState,
  type FieldChange,
  type States,
  type TreeNode,
} from '../domain/index.js';
import type {
  ChangelogEntry,
  ChangelogRepository,
  ChangeNotices,
  Clock,
  IdGenerator,
  NodeRepository,
  RequestContentRepository,
  Transaction,
  UndoRecords,
} from './ports.js';

export interface ChangelogDependencies {
  readonly nodes: NodeRepository;
  readonly contents: RequestContentRepository;
  readonly entries: ChangelogRepository;
  readonly undo: UndoRecords;
  readonly notices: ChangeNotices;
  readonly transaction: Transaction;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** What a command touches: the elements it names (their collections are tracked) and, for a new collection, the workspace. */
export interface TrackScope {
  readonly workspaceId?: string | undefined;
  readonly nodeIds?: readonly string[] | undefined;
  /** Replaces the generated summary of the entry. */
  readonly summary?: string | undefined;
  readonly revertedTo?: string | undefined;
}

const NO_STATES: States = new Map();

const stateOf = (byRoot: ReadonlyMap<string, States>, root: string): States => byRoot.get(root) ?? NO_STATES;
const DEFAULT_LIMIT = 100;

/** One element of an entry as the changelog panel shows it, with a diff that can be hidden. */
export interface ElementChangeView {
  readonly id: string;
  readonly kind: 'created' | 'changed' | 'deleted';
  readonly name: string;
  readonly fields: readonly FieldChange[];
}

export interface ChangelogView {
  readonly id: string;
  readonly at: string;
  readonly profileName: string;
  readonly summary: string;
  readonly revertedTo: string | undefined;
  readonly changes: readonly ElementChangeView[];
}

const viewOf = (change: Change): ElementChangeView => ({
  id: change.id,
  kind: change.before === undefined ? 'created' : change.after === undefined ? 'deleted' : 'changed',
  name: subjectOf(change).node.name,
  fields: fieldChanges(change),
});

/** Elements of `states` ordered so that every parent comes before its children. */
export function parentsFirst(states: readonly ElementState[]): ElementState[] {
  const parentOf = new Map(states.map((state) => [state.node.id, state.node.parentId]));
  const depth = (id: string): number => {
    const parent = parentOf.get(id);
    return parent === undefined || !parentOf.has(parent) ? 0 : depth(parent) + 1;
  };
  return [...states].sort((a, b) => depth(a.node.id) - depth(b.node.id) || a.node.position - b.node.position);
}

/**
 * The changelog of the collections. `track` wraps a command: the command, its changelog entry, its undo record and its
 * change notice are written in one transaction (GR-17). `revert` returns a collection to the state after an entry, as a
 * new change.
 */
export class ChangelogService {
  public constructor(private readonly deps: ChangelogDependencies) {}

  /** Runs the command and records what it did to each collection it touched. */
  public track<T>(scope: TrackScope, author: string, work: () => T): T {
    return this.deps.transaction.run(() => {
      const workspaceId = this.workspaceOf(scope);
      if (workspaceId === undefined) return work();
      const listBefore = this.deps.nodes.list(workspaceId);
      const rootsBefore = rootsOf(listBefore);
      const touched = (scope.nodeIds ?? []).flatMap((id) => rootsBefore.get(id) ?? []);
      const before = this.statesByRoot(listBefore, new Set(touched));
      const result = work();
      const listAfter = this.deps.nodes.list(workspaceId);
      const known = new Set(rootsBefore.values());
      const added = [...new Set(rootsOf(listAfter).values())].filter((root) => !known.has(root));
      const roots = [...new Set([...touched, ...added])];
      const after = this.statesByRoot(listAfter, new Set(roots));
      for (const root of roots) {
        const changes = diffStates(stateOf(before, root), stateOf(after, root));
        if (changes.length > 0) this.write(workspaceId, root, changes, author, scope);
      }
      return result;
    });
  }

  /** The newest entries of the collection, newest first. */
  public list(collectionId: string, limit = DEFAULT_LIMIT): ChangelogEntry[] {
    return this.deps.entries.list(collectionId, limit);
  }

  /** The newest entries as the changelog panel shows them: time, who, what and the diff of every element. */
  public history(collectionId: string, limit = DEFAULT_LIMIT): ChangelogView[] {
    return this.list(collectionId, limit).map((entry) => ({
      id: entry.id,
      at: entry.at,
      profileName: entry.profileName,
      summary: entry.summary,
      revertedTo: entry.revertedTo,
      changes: entry.changes.map(viewOf),
    }));
  }

  /** Returns the collection to the state right after the entry; the revert is itself recorded as a new entry. */
  public revert(entryId: string, author: string): void {
    this.returnTo(entryId, author, false);
  }

  /** Returns the collection to the state right before the entry, undoing that entry and everything after it. */
  public undo(entryId: string, author: string): void {
    this.returnTo(entryId, author, true);
  }

  private returnTo(entryId: string, author: string, before: boolean): void {
    const entry = this.deps.entries.find(entryId);
    if (entry === undefined) throw new WorkspaceError('NOT_FOUND', 'The change does not exist.');
    const root = this.deps.nodes.find(entry.collectionId);
    if (root === undefined) throw new WorkspaceError('NOT_FOUND', 'The collection is in the trash or deleted.');
    const newer = this.deps.entries.newerThan(entry.collectionId, entryId);
    const current = this.statesOfRoot(this.deps.nodes.list(entry.workspaceId), root.id);
    const target = undoChanges(
      current,
      [...newer, ...(before ? [entry] : [])].flatMap((item) => item.changes),
    );
    const scope = {
      nodeIds: [root.id],
      summary: before ? `Undid the change of ${entry.at}` : `Reverted to the change of ${entry.at}`,
      revertedTo: before ? undefined : entryId,
    };
    this.track(scope, author, () => {
      this.restore(diffStates(current, target));
    });
  }

  /** Writes the elements of the states back (parents first) and deletes the ones the changes removed. */
  public restore(changes: readonly Change[]): void {
    for (const change of changes.filter((item) => item.after === undefined)) this.deps.nodes.delete(change.id);
    const kept = changes.flatMap((change) => (change.after === undefined ? [] : [change.after]));
    for (const state of parentsFirst(kept)) this.put(state);
  }

  /** Inserts or replaces one saved element with its content. */
  public put(state: ElementState): void {
    this.deps.nodes.upsert(state.node);
    if (state.stored !== undefined)
      this.deps.contents.save(state.node.id, state.stored.content, state.stored.createdBy);
  }

  /** The state of every element of the collections, by collection. */
  public statesByRoot(nodes: readonly TreeNode[], roots: ReadonlySet<string>): Map<string, States> {
    const owner = rootsOf(nodes);
    return new Map(
      [...roots].map((root) => [root, this.statesIn(nodes.filter((node) => owner.get(node.id) === root))]),
    );
  }

  /** The state of one collection with everything below it. */
  public statesOfRoot(nodes: readonly TreeNode[], root: string): States {
    return stateOf(this.statesByRoot(nodes, new Set([root])), root);
  }

  private statesIn(nodes: readonly TreeNode[]): States {
    return new Map(
      nodes.map((node) => [
        node.id,
        { node, stored: node.kind === 'request' ? this.deps.contents.find(node.id) : undefined },
      ]),
    );
  }

  private workspaceOf(scope: TrackScope): string | undefined {
    if (scope.workspaceId !== undefined) return scope.workspaceId;
    const first = scope.nodeIds?.[0];
    return first === undefined ? undefined : this.deps.nodes.find(first)?.workspaceId;
  }

  private write(
    workspaceId: string,
    collectionId: string,
    changes: readonly Change[],
    author: string,
    scope: TrackScope,
  ): void {
    const at = this.deps.clock.now().toISOString();
    const entry: ChangelogEntry = {
      id: this.deps.ids.next(),
      workspaceId,
      collectionId,
      at,
      profileName: author,
      summary: scope.summary ?? summarise(changes),
      revertedTo: scope.revertedTo,
      changes,
    };
    this.deps.entries.append(entry);
    this.deps.undo.record(entry.id, at);
    this.deps.notices.record('collection', collectionId, 'change');
  }
}
