import { describe, expect, it } from 'vitest';
import type { NodeView } from './api.js';
import { filterPlaces, pathOf, places } from './paths.js';

const node = (id: string, name: string, kind: NodeView['kind'], parentId?: string, position = 0): NodeView => ({
  id,
  workspaceId: 'w',
  ...(parentId === undefined ? {} : { parentId }),
  kind,
  name,
  position,
  description: '',
  tags: [],
  status: 'draft',
  createdAt: 't',
  modifiedAt: 't',
});

const NODES = [
  node('c2', 'Users', 'collection', undefined, 1),
  node('c1', 'Orders', 'collection', undefined, 0),
  node('f1', 'Public', 'folder', 'c1', 0),
  node('f2', 'Admin', 'folder', 'c1', 1),
  node('r1', 'List orders', 'request', 'f1'),
];

describe('paths of the tree', () => {
  it('Given a request in a folder, when its path is built, then it runs from the collection down; an unknown id has none', () => {
    expect(pathOf(NODES, 'r1')).toEqual(['Orders', 'Public', 'List orders']);
    expect(pathOf(NODES, 'c1')).toEqual(['Orders']);
    expect(pathOf(NODES, 'nope')).toEqual([]);
  });

  it('Given collections, folders and requests, when the places are listed, then only containers appear in tree order with their depth', () => {
    expect(places(NODES).map((place) => [place.path.join('/'), place.depth])).toEqual([
      ['Orders', 0],
      ['Orders/Public', 1],
      ['Orders/Admin', 1],
      ['Users', 0],
    ]);
  });

  it('Given a search text, when places are filtered, then names match ignoring case and an empty text keeps all', () => {
    const all = places(NODES);
    expect(filterPlaces(all, '')).toHaveLength(4);
    expect(filterPlaces(all, '  ')).toHaveLength(4);
    expect(filterPlaces(all, 'PUB').map((place) => place.id)).toEqual(['f1']);
    expect(filterPlaces(all, 'orders / adm').map((place) => place.id)).toEqual(['f2']);
  });
});
