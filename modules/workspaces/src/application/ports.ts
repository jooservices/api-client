import type {
  Activity,
  AttentionItem,
  RecentElement,
  RunSummary,
  Example,
  Change,
  ElementState,
  ElementKind,
  Placement,
  TreeNode,
  Workspace,
  WorkspaceDocument,
  WorkspaceElement,
} from '../domain/index.js';

export interface WorkspaceRepository {
  /** Every workspace of the profile. */
  list(profileId: string): Workspace[];
  find(id: string): Workspace | undefined;
  insert(workspace: Workspace): void;
  update(workspace: Workspace): void;
  /** Deletes the workspace with its documents, elements and activity. */
  delete(id: string): void;
  /** True when another workspace of the profile has the name (ignoring case). */
  nameTaken(profileId: string, name: string, exceptId?: string): boolean;
}

export interface DocumentRepository {
  list(workspaceId: string): WorkspaceDocument[];
  find(id: string): WorkspaceDocument | undefined;
  insert(document: WorkspaceDocument): void;
  update(document: WorkspaceDocument): void;
  /** Makes every document of the workspace unpinned. */
  unpinAll(workspaceId: string): void;
}

export interface ElementRepository {
  list(workspaceId: string): WorkspaceElement[];
  /** The elements with the ids, in the order of the ids; unknown ids are skipped. */
  findMany(ids: readonly string[]): WorkspaceElement[];
  insert(element: WorkspaceElement): void;
  move(ids: readonly string[], workspaceId: string): void;
  counts(workspaceId: string): Partial<Record<ElementKind, number>>;
}

export interface ActivityLog {
  record(workspaceId: string, text: string, at: string): void;
  /** The latest entries, newest first. */
  recent(workspaceId: string, limit: number): Activity[];
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

export interface NodeRepository {
  /** Every node of the workspace, in no particular order. */
  list(workspaceId: string): TreeNode[];
  find(id: string): TreeNode | undefined;
  insert(node: TreeNode): void;
  /** Changes name, description, method and modification time. */
  update(node: TreeNode): void;
  /** Deletes the node and everything below it. */
  delete(id: string): void;
  /** Applies every placement in one transaction, so the order is never half changed. */
  place(placements: readonly Placement[]): void;
  /** Inserts the node or replaces every field of the node with that id (used to restore a saved state). */
  upsert(node: TreeNode): void;
}

/** One entry of the changelog of a collection: who changed what, and exactly what changed (for revert and undo). */
export interface ChangelogEntry {
  readonly id: string;
  readonly workspaceId: string;
  readonly collectionId: string;
  readonly at: string;
  readonly profileName: string;
  readonly summary: string;
  /** The entry this one reverted the collection to, when it is a revert. */
  readonly revertedTo: string | undefined;
  readonly changes: readonly Change[];
}

export interface ChangelogRepository {
  append(entry: ChangelogEntry): void;
  /** The newest entries of the collection, newest first. */
  list(collectionId: string, limit: number): ChangelogEntry[];
  find(id: string): ChangelogEntry | undefined;
  /** The entries of the collection written after the entry, newest first. */
  newerThan(collectionId: string, id: string): ChangelogEntry[];
}

/** The undo record of a change: it says that the entry can be undone with its stored changes (GR-17). */
export interface UndoRecords {
  record(entryId: string, at: string): void;
}

/** The change notice other processes poll to learn that something changed. */
export interface ChangeNotices {
  record(entity: string, entityId: string, action: string): void;
}

/** Runs the work in one write transaction. */
export interface Transaction {
  run<T>(work: () => T): T;
}

/** A deleted collection with everything below it, kept until it is recovered, deleted for good or purged. */
export interface TrashItem {
  readonly id: string;
  readonly workspaceId: string;
  readonly collectionId: string;
  readonly name: string;
  readonly deletedAt: string;
  readonly deletedBy: string;
  readonly states: readonly ElementState[];
}

export interface TrashRepository {
  add(item: TrashItem): void;
  /** The items of the workspace, newest first. */
  list(workspaceId: string): TrashItem[];
  find(id: string): TrashItem | undefined;
  remove(id: string): void;
  /** Every item of every workspace, oldest first. */
  all(): TrashItem[];
}

/** What a saved request keeps besides its place in the tree: the request itself and who saved it first. */
export interface StoredRequest {
  readonly content: string;
  readonly createdBy: string;
}

export interface RequestContentRepository {
  find(nodeId: string): StoredRequest | undefined;
  /** Inserts the content of a request node or replaces it; the creator is kept when the node already has content. */
  save(nodeId: string, content: string, createdBy: string): void;
}

export interface ExampleRepository {
  /** The examples of one request, oldest first. */
  listFor(requestId: string): Example[];
  /** The examples of every request in the list, oldest first. */
  listForMany(requestIds: readonly string[]): Example[];
  find(id: string): Example | undefined;
  insert(example: Example): void;
  update(example: Example): void;
  delete(id: string): void;
}

/** The collections and requests of a profile that changed last, across its workspaces. */
export interface RecentElements {
  recent(profileId: string, limit: number): RecentElement[];
}

/** A feature that adds to the Home page: the runner supplies runs, mocks and folder sync supply attention items. */
export interface HomeProvider {
  runs(profileId: string, limit: number): RunSummary[];
  attention(profileId: string): AttentionItem[];
}
