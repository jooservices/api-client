import { describe, expect, it } from 'vitest';
import { expandAll, kindOf, visibleRows } from './tree.js';

const DOC = {
  name: 'Ann',
  tags: ['a', 'b'],
  'full name': { first: 'A', empty: {}, list: [] },
  n: 1,
  ok: true,
  none: null,
};

describe('kindOf', () => {
  it('Given every JSON value, when classified, then each gets its type', () => {
    expect([{}, [], 'x', 1, true, null].map(kindOf)).toEqual([
      'object',
      'array',
      'string',
      'number',
      'boolean',
      'null',
    ]);
  });
});

describe('visibleRows', () => {
  it('Given a collapsed document, when the rows are listed, then only the root shows with its size', () => {
    expect(visibleRows(DOC, new Set())).toEqual([
      expect.objectContaining({
        id: '$',
        depth: 0,
        label: '$',
        kind: 'object',
        count: 6,
        summary: '{6}',
        expandable: true,
        expanded: false,
      }),
    ]);
  });

  it('Given an expanded root, when the rows are listed, then its children show with types, counts and values', () => {
    const rows = visibleRows(DOC, new Set(['$']));
    expect(rows.map((row) => `${row.label} ${row.summary} ${row.kind}`)).toEqual([
      '$ {6} object',
      'name "Ann" string',
      'tags [2] array',
      'full name {3} object',
      'n 1 number',
      'ok true boolean',
      'none null null',
    ]);
    expect(rows.slice(1).every((row) => row.depth === 1)).toBe(true);
  });

  it('Given nested expansion, when the rows are listed, then paths use the JSONPath rules and containers without children cannot expand', () => {
    const rows = visibleRows(DOC, new Set(['$', '$.tags', "$['full name']"]));
    const ids = rows.map((row) => row.id);
    expect(ids).toContain('$.tags[0]');
    expect(ids).toContain("$['full name'].first");
    const empty = rows.find((row) => row.id === "$['full name'].empty");
    expect(empty).toMatchObject({ count: 0, expandable: false, expanded: false, summary: '{0}' });
    expect(rows.find((row) => row.id === '$.tags[1]')).toMatchObject({ label: '1', depth: 2 });
  });

  it('Given a very long string, when listed, then it is cut with an ellipsis', () => {
    const [row] = visibleRows('x'.repeat(200), new Set());
    expect(row?.summary).toBe(JSON.stringify(`${'x'.repeat(80)}…`));
    expect(row?.expandable).toBe(false);
  });

  it('Given an id marked expanded but a node without children, when listed, then it stays collapsed', () => {
    expect(visibleRows([], new Set(['$']))[0]).toMatchObject({ expanded: false, expandable: false });
  });
});

describe('expandAll', () => {
  it('Given a nested document, when everything is expanded, then every container with children is in the set', () => {
    const all = expandAll(DOC, 100);
    expect([...all.ids].sort()).toEqual(['$', '$.tags', "$['full name']"]);
    expect(all.truncated).toBe(false);
  });

  it('Given a scalar or an empty container, when expanded, then nothing is expanded', () => {
    expect(expandAll(1, 10)).toEqual({ ids: new Set(), truncated: false });
    expect(expandAll({}, 10)).toEqual({ ids: new Set(), truncated: false });
  });

  it('Given more containers than the limit, when everything is expanded, then it stops at the limit and says so', () => {
    const doc = Array.from({ length: 50 }, (_, index) => ({ index }));
    const all = expandAll(doc, 10);
    expect(all.ids.size).toBe(10);
    expect(all.truncated).toBe(true);
  });

  it('Given exactly as many containers as the limit, when expanded, then nothing is cut', () => {
    const doc = [{ a: 1 }, { b: 2 }];
    const all = expandAll(doc, 3);
    expect(all.ids.size).toBe(3);
    expect(all.truncated).toBe(false);
  });
});
