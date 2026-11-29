// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EXPAND_LIMIT, ResponseTree } from './response-tree.js';

const DOC = JSON.stringify({ name: 'Ann', 'full name': { first: 'A' }, tags: ['x', 'y'] });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function clipboard(): string[] {
  const written: string[] = [];
  vi.stubGlobal('navigator', {
    clipboard: {
      writeText: (text: string) => {
        written.push(text);
        return Promise.resolve();
      },
    },
  });
  return written;
}

describe('ResponseTree', () => {
  it('Given a JSON body, when the tree opens, then the root is expanded and every node shows its type and count', () => {
    render(<ResponseTree text={DOC} />);
    expect(screen.getByRole('tree', { name: 'Response tree' })).toBeTruthy();
    expect(screen.getByText('{3}')).toBeTruthy();
    expect(screen.getByText('"Ann"')).toBeTruthy();
    expect(screen.getByText('[2]')).toBeTruthy();
    expect(screen.getAllByText('object').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('treeitem')).toHaveLength(4);
  });

  it('Given a collapsed node, when it is expanded and collapsed again, then its children come and go', () => {
    render(<ResponseTree text={DOC} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand tags' }));
    expect(screen.getAllByRole('treeitem')).toHaveLength(6);
    expect(screen.getByRole('treeitem', { name: /0/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse tags' }));
    expect(screen.getAllByRole('treeitem')).toHaveLength(4);
  });

  it('Given Expand all and Collapse all, when used, then every container opens and then only the root stays', () => {
    render(<ResponseTree text={DOC} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getAllByRole('treeitem')).toHaveLength(7);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.getAllByRole('treeitem')).toHaveLength(1);
    expect(screen.getByRole('treeitem').getAttribute('aria-expanded')).toBe('false');
  });

  it('Given a document with more containers than the limit, when Expand all is used, then a note says it was cut', () => {
    const big = JSON.stringify(Array.from({ length: EXPAND_LIMIT + 5 }, (_, index) => ({ index })));
    render(<ResponseTree text={big} />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getByText(`Only the first ${String(EXPAND_LIMIT)} containers were expanded.`)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.queryByText(/Only the first/)).toBeNull();
  });

  it('Given a node that is hovered or focused, when Copy JSONPath is used, then its path is copied and announced', () => {
    const written = clipboard();
    const onCopyPath = vi.fn();
    render(<ResponseTree text={DOC} onCopyPath={onCopyPath} />);
    const row = screen.getByRole('treeitem', { name: /full name/ });
    fireEvent.mouseEnter(row);
    expect(row.getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Copy JSONPath of full name' }));
    expect(written).toEqual(["$['full name']"]);
    expect(onCopyPath).toHaveBeenCalledWith("$['full name']");
    expect(screen.getByText("Copied $['full name']")).toBeTruthy();
  });

  it('Given a focused node, when the copy button is used without a listener, then the path is still copied', () => {
    const written = clipboard();
    render(<ResponseTree text={DOC} />);
    fireEvent.focus(screen.getByRole('treeitem', { name: /tags/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy JSONPath of tags' }));
    expect(written).toEqual(['$.tags']);
  });

  it('Given the arrow keys, when a node has focus, then Right expands, Left collapses and other keys do nothing', () => {
    render(<ResponseTree text={DOC} />);
    const tags = screen.getByRole('treeitem', { name: /tags/ });
    fireEvent.keyDown(tags, { key: 'ArrowLeft' });
    expect(screen.getAllByRole('treeitem')).toHaveLength(4);
    fireEvent.keyDown(tags, { key: 'ArrowRight' });
    expect(screen.getAllByRole('treeitem')).toHaveLength(6);
    fireEvent.keyDown(screen.getByRole('treeitem', { name: /tags/ }), { key: 'ArrowRight' });
    expect(screen.getAllByRole('treeitem')).toHaveLength(6);
    fireEvent.keyDown(screen.getByRole('treeitem', { name: /tags/ }), { key: 'ArrowLeft' });
    expect(screen.getAllByRole('treeitem')).toHaveLength(4);
    fireEvent.keyDown(screen.getByRole('treeitem', { name: /Ann/ }), { key: 'ArrowRight' });
    expect(screen.getAllByRole('treeitem')).toHaveLength(4);
    fireEvent.keyDown(screen.getByRole('treeitem', { name: /tags/ }), { key: 'x' });
    expect(screen.getAllByRole('treeitem')).toHaveLength(4);
  });

  it('Given text that is not JSON, when the tree opens, then the problem is shown', () => {
    render(<ResponseTree text="{broken" />);
    expect(screen.getByRole('alert').textContent).toContain('The body is not valid JSON');
  });

  it('Given a huge array, when the tree opens, then only the rows in view are drawn', () => {
    const huge = JSON.stringify(Array.from({ length: 100_000 }, (_, index) => index));
    render(<ResponseTree text={huge} />);
    expect(screen.getAllByRole('treeitem').length).toBeLessThan(40);
    expect(screen.getByText('[100000]')).toBeTruthy();
  });
});
