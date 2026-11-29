import type { NodeRepository } from './ports.js';

/** The collection that a node belongs to: the node itself when it is a collection, else its topmost ancestor. */
export function rootCollectionId(nodes: Pick<NodeRepository, 'find'>, nodeId: string): string | undefined {
  let current = nodes.find(nodeId);
  while (current?.parentId !== undefined) current = nodes.find(current.parentId);
  return current?.kind === 'collection' ? current.id : undefined;
}
