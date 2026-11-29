import type { NodeView } from './api.js';

/** The names from the collection down to the node ("Orders / Public / Get order"). */
export function pathOf(nodes: readonly NodeView[], id: string): string[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const names: string[] = [];
  for (
    let node = byId.get(id);
    node !== undefined;
    node = node.parentId === undefined ? undefined : byId.get(node.parentId)
  ) {
    names.unshift(node.name);
  }
  return names;
}

export interface Place {
  readonly id: string;
  /** The names from the collection down to this collection or folder. */
  readonly path: readonly string[];
  readonly depth: number;
}

/** Every collection and folder in tree order with its path, for choosing where to save. */
export function places(nodes: readonly NodeView[]): Place[] {
  const children = new Map<string | undefined, NodeView[]>();
  for (const node of nodes.filter((item) => item.kind !== 'request')) {
    children.set(node.parentId, [...(children.get(node.parentId) ?? []), node]);
  }
  const walk = (parentId: string | undefined, path: readonly string[]): Place[] =>
    (children.get(parentId) ?? [])
      .sort((a, b) => a.position - b.position)
      .flatMap((node) => [
        { id: node.id, path: [...path, node.name], depth: path.length },
        ...walk(node.id, [...path, node.name]),
      ]);
  return walk(undefined, []);
}

/** The places whose path contains the text (ignoring case); an empty text keeps them all. */
export function filterPlaces(all: readonly Place[], query: string): Place[] {
  const needle = query.trim().toLowerCase();
  return needle === '' ? [...all] : all.filter((place) => place.path.join(' / ').toLowerCase().includes(needle));
}
