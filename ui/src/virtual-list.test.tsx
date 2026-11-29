// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VirtualList, scrollToReveal, windowRange } from './index.js';

afterEach(cleanup);

describe('window range', () => {
  it('Given a scroll position, when the range is computed, then the rows in view plus the overscan are drawn', () => {
    expect(windowRange(1000, 20, 100, 0)).toEqual({ start: 0, end: 10 });
    expect(windowRange(1000, 20, 100, 2000)).toEqual({ start: 95, end: 110 });
    expect(windowRange(8, 20, 100, 0, 0)).toEqual({ start: 0, end: 5 });
    expect(windowRange(3, 20, 100, 0)).toEqual({ start: 0, end: 3 });
  });

  it('Given a row, when asked to reveal it, then the list scrolls only when it is outside the view', () => {
    expect(scrollToReveal(0, 20, 100, 200)).toBe(0);
    expect(scrollToReveal(20, 20, 100, 0)).toBe(320);
    expect(scrollToReveal(2, 20, 100, 0)).toBe(0);
  });
});

const list = (count: number, reveal?: number) => (
  <VirtualList
    label="Rows"
    role="list"
    items={Array.from({ length: count }, (_, index) => index)}
    rowHeight={20}
    height={100}
    reveal={reveal}
    rowKey={(index) => `row-${String(index)}`}
    renderRow={(index) => <span>{`row ${String(index)}`}</span>}
  />
);

describe('VirtualList', () => {
  it('Given a thousand rows, when rendered, then only the rows in view are in the document', () => {
    render(list(1000));
    expect(screen.getByRole('list', { name: 'Rows' })).toBeTruthy();
    expect(screen.getAllByText(/^row \d+$/).length).toBe(10);
    expect(screen.getByText('row 0')).toBeTruthy();
    expect(screen.queryByText('row 500')).toBeNull();
  });

  it('Given a scroll, when the list scrolls, then the rows in the new view are drawn', () => {
    render(list(1000));
    fireEvent.scroll(screen.getByRole('list', { name: 'Rows' }), { target: { scrollTop: 4000 } });
    expect(screen.getByText('row 200')).toBeTruthy();
    expect(screen.queryByText('row 0')).toBeNull();
  });

  it('Given a row to reveal, when it changes, then the list scrolls to it; the same row again changes nothing', () => {
    const { rerender } = render(list(1000, 0));
    rerender(list(1000, 100));
    expect(screen.getByText('row 100')).toBeTruthy();
    rerender(list(1000, 100));
    expect(screen.getByText('row 100')).toBeTruthy();
    rerender(list(1000, 101));
    expect(screen.getByText('row 101')).toBeTruthy();
    rerender(list(1000, undefined));
    expect(screen.getByText('row 101')).toBeTruthy();
  });

  it('Given a tree role, then rows use presentation wrappers so children provide treeitem roles', () => {
    render(
      <VirtualList
        label="Nodes"
        role="tree"
        items={['a']}
        rowHeight={20}
        height={40}
        rowKey={(item) => item}
        renderRow={(item) => (
          <div role="treeitem" aria-selected={false}>
            {item}
          </div>
        )}
      />,
    );
    expect(screen.getByRole('tree', { name: 'Nodes' })).toBeTruthy();
    expect(screen.getByRole('treeitem', { name: 'a' })).toBeTruthy();
  });
});
