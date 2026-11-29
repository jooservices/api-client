import { describe, expect, it } from 'vitest';
import type { NodeView } from './api.js';
import {
  allTags,
  childrenIndex,
  dropTarget,
  expandableIds,
  filterByTags,
  keyTarget,
  visibleRows,
} from './tree-model.js';

const node = (id: string, parentId: string | undefined, kind: NodeView['kind'], position: number): NodeView => ({
  id,
  workspaceId: 'w',
  ...(parentId === undefined ? {} : { parentId }),
  kind,
  name: id,
  position,
  description: '',
  tags: [],
  status: 'draft',
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
});

/** c1 { f1 { r1, r2 }, r3 }, c2. Listed out of order on purpose. */
const NODES: NodeView[] = [
  node('r2', 'f1', 'request', 1),
  node('c2', undefined, 'collection', 1),
  node('r3', 'c1', 'request', 1),
  node('c1', undefined, 'collection', 0),
  node('r1', 'f1', 'request', 0),
  node('f1', 'c1', 'folder', 0),
];

const by = (id: string): NodeView => {
  const found = NODES.find((n) => n.id === id);
  if (found === undefined) throw new Error(`No node ${id}`);
  return found;
};

describe('tree model', () => {
  it('Given a flat list, when indexed, then every level is in its explicit order', () => {
    const index = childrenIndex(NODES);
    expect(index.get(undefined)?.map((n) => n.id)).toEqual(['c1', 'c2']);
    expect(index.get('f1')?.map((n) => n.id)).toEqual(['r1', 'r2']);
  });

  it('Given collapsed and expanded nodes, when the rows are built, then only the children of expanded nodes appear, with their depth', () => {
    expect(visibleRows(NODES, new Set()).map((r) => r.node.id)).toEqual(['c1', 'c2']);
    const rows = visibleRows(NODES, new Set(['c1', 'f1']));
    expect(rows.map((r) => [r.node.id, r.depth])).toEqual([
      ['c1', 0],
      ['f1', 1],
      ['r1', 2],
      ['r2', 2],
      ['r3', 1],
      ['c2', 0],
    ]);
    expect(rows[0]).toMatchObject({ hasChildren: true, expanded: true });
    expect(rows[5]).toMatchObject({ hasChildren: false, expanded: false });
    expect(visibleRows(NODES, new Set(['c2']))[1]).toMatchObject({ expanded: false });
  });

  it('Given a tree, when asked for the expandable nodes, then those with children are listed once', () => {
    expect(expandableIds(NODES).sort()).toEqual(['c1', 'f1']);
  });

  it('Given a drop inside a container, when the target is computed, then it is appended; a request cannot take children', () => {
    expect(dropTarget(NODES, by('r3'), by('f1'), 'inside')).toEqual({ parentId: 'f1', index: 2 });
    expect(dropTarget(NODES, by('r1'), by('r3'), 'inside')).toEqual({ parentId: 'c1', index: 1 });
  });

  it('Given a drop before or after a sibling, when computed, then the index accounts for the dragged node leaving its place', () => {
    expect(dropTarget(NODES, by('r1'), by('r2'), 'after')).toEqual({ parentId: 'f1', index: 1 });
    expect(dropTarget(NODES, by('r2'), by('r1'), 'before')).toEqual({ parentId: 'f1', index: 0 });
    expect(dropTarget(NODES, by('r3'), by('r1'), 'before')).toEqual({ parentId: 'f1', index: 0 });
    expect(dropTarget(NODES, by('r3'), by('r2'), 'after')).toEqual({ parentId: 'f1', index: 2 });
    expect(dropTarget(NODES, by('c2'), by('c1'), 'before')).toEqual({ parentId: undefined, index: 0 });
  });

  it('Given keyboard moves, when computed, then up, down, in and out give the new place or nothing', () => {
    expect(keyTarget(NODES, by('r3'), 'up')).toEqual({ parentId: 'c1', index: 0 });
    expect(keyTarget(NODES, by('f1'), 'up')).toBeUndefined();
    expect(keyTarget(NODES, by('f1'), 'down')).toEqual({ parentId: 'c1', index: 1 });
    expect(keyTarget(NODES, by('r3'), 'down')).toBeUndefined();
    expect(keyTarget(NODES, by('r3'), 'in')).toEqual({ parentId: 'f1', index: 2 });
    expect(keyTarget(NODES, by('f1'), 'in')).toBeUndefined();
    expect(keyTarget(NODES, by('c2'), 'in')).toBeUndefined();
    expect(keyTarget(NODES, by('r1'), 'out')).toEqual({ parentId: 'c1', index: 1 });
    expect(keyTarget(NODES, by('r3'), 'out')).toBeUndefined();
    expect(keyTarget(NODES, by('c1'), 'out')).toBeUndefined();
  });

  it('Given a collection of 1,000 requests, when it is expanded, then the rows are built in well under 100 ms', () => {
    const many = [node('big', undefined, 'collection', 0)];
    for (let i = 0; i < 1000; i += 1) many.push(node(`q${String(i)}`, 'big', 'request', i));
    const started = performance.now();
    const rows = visibleRows(many, new Set(['big']));
    expect(rows).toHaveLength(1001);
    expect(performance.now() - started).toBeLessThan(100);
  });
});

describe('tags in the tree', () => {
  const tagged = (id: string, tags: string[], parentId?: string, kind: NodeView['kind'] = 'collection'): NodeView => ({
    ...node(id, parentId, kind, 0),
    tags,
  });
  const NODES_WITH_TAGS: NodeView[] = [
    tagged('c1', ['Payments', 'ops']),
    tagged('c2', ['payments']),
    tagged('c3', ['Ops', 'beta']),
    tagged('c4', []),
    tagged('f1', ['ignored'], 'c1', 'folder'),
    tagged('r1', [], 'f1', 'request'),
    tagged('r2', [], 'c4', 'request'),
  ];

  it('Given collections with tags, when the tags are listed, then each appears once, ignoring case, in alphabetical order, from collections only', () => {
    expect(allTags(NODES_WITH_TAGS)).toEqual(['beta', 'ops', 'Payments']);
    expect(allTags([])).toEqual([]);
  });

  it('Given no selected tag, when filtered, then every node stays', () => {
    expect(filterByTags(NODES_WITH_TAGS, [])).toBe(NODES_WITH_TAGS);
  });

  it('Given one selected tag, when filtered, then the collections that have it stay with everything below them, ignoring case', () => {
    expect(filterByTags(NODES_WITH_TAGS, ['PAYMENTS']).map((n) => n.id)).toEqual(['c1', 'c2', 'f1', 'r1']);
  });

  it('Given several selected tags, when filtered, then only collections with all of them stay; an unknown tag leaves nothing', () => {
    expect(filterByTags(NODES_WITH_TAGS, ['payments', 'ops']).map((n) => n.id)).toEqual(['c1', 'f1', 'r1']);
    expect(filterByTags(NODES_WITH_TAGS, ['nope'])).toEqual([]);
  });
});
