import type { TreeNode } from './tree.js';

/** The saved content of a request and who saved it first. */
interface StoredContent {
  readonly content: string;
  readonly createdBy: string;
}

/** A collection, folder or request as it is saved: its node and, for a request with content, that content. */
export interface ElementState {
  readonly node: TreeNode;
  readonly stored: StoredContent | undefined;
}

export type States = ReadonlyMap<string, ElementState>;

/** What one command did to one element: it was created (no `before`), deleted (no `after`) or changed. */
export type Change =
  | { readonly id: string; readonly before: undefined; readonly after: ElementState }
  | { readonly id: string; readonly before: ElementState; readonly after: ElementState | undefined };

export interface FieldChange {
  readonly path: string;
  readonly before: unknown;
  readonly after: unknown;
}

export const DEFAULT_RETENTION_DAYS = 30;

const DAY_MS = 86_400_000;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A state without its modification time, so that saving the same content again is not a change. */
const comparable = (state: ElementState | undefined): unknown =>
  state === undefined ? undefined : { ...state, node: { ...state.node, modifiedAt: '' } };

/** The elements that differ between two states of a collection, by id. */
export function diffStates(before: States, after: States): Change[] {
  const created: Change[] = [...after]
    .filter(([id]) => !before.has(id))
    .map(([id, to]) => ({ id, before: undefined, after: to }));
  const known: Change[] = [...before].map(([id, from]) => ({ id, before: from, after: after.get(id) }));
  return [...created, ...known]
    .filter((change) => !same(comparable(change.before), comparable(change.after)))
    .sort((a, b) => a.id.localeCompare(b.id));
}

/** The state that results from undoing the changes, applied in the order given (newest first for a revert). */
export function undoChanges(state: States, changes: readonly Change[]): States {
  const next = new Map(state);
  for (const change of changes) {
    if (change.before === undefined) next.delete(change.id);
    else next.set(change.id, change.before);
  }
  return next;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The field-level differences between two JSON values, with dotted paths. */
export function jsonDiff(before: unknown, after: unknown, path = ''): FieldChange[] {
  if (isObject(before) && isObject(after)) {
    const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
    return keys.flatMap((key) => jsonDiff(before[key], after[key], path === '' ? key : `${path}.${key}`));
  }
  return same(before, after) ? [] : [{ path, before, after }];
}

/** The differences of one change as fields (the modification time is not one); a created or deleted element is whole. */
export function fieldChanges(change: Change): FieldChange[] {
  return jsonDiff(change.before, change.after).filter((field) => field.path !== 'node.modifiedAt');
}

/** The element a change is about: its state after the change, or before it when it was deleted. */
export const subjectOf = (change: Change): ElementState =>
  change.before === undefined ? change.after : (change.after ?? change.before);

const nameOf = (first: Change, count: number): string => {
  const { node } = subjectOf(first);
  const label = `${node.kind} "${node.name}"`;
  return count === 1 ? label : `${label} and ${String(count - 1)} more`;
};

const part = (verb: string, group: readonly Change[]): string[] => {
  const [first] = group;
  return first === undefined ? [] : [`${verb} ${nameOf(first, group.length)}`];
};

/** One line for the changelog: what happened to how many elements. */
export function summarise(changes: readonly Change[]): string {
  const created = changes.filter((change) => change.before === undefined);
  const deleted = changes.filter((change) => change.after === undefined);
  const changed = changes.filter((change) => change.before !== undefined && change.after !== undefined);
  return [...part('Created', created), ...part('Changed', changed), ...part('Deleted', deleted)].join('; ');
}

/** True when an item deleted at `deletedAt` is older than the retention period at `now`. */
export function isExpired(deletedAt: string, now: Date, retentionDays: number): boolean {
  return Date.parse(deletedAt) < now.getTime() - retentionDays * DAY_MS;
}

/** The root collection of every node, by node id. */
export function rootsOf(nodes: readonly TreeNode[]): ReadonlyMap<string, string> {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const rootOf = (node: TreeNode): string => {
    const parent = node.parentId === undefined ? undefined : byId.get(node.parentId);
    return parent === undefined ? node.id : rootOf(parent);
  };
  return new Map(nodes.map((node) => [node.id, rootOf(node)]));
}
