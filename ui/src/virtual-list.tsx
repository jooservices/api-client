import { useState, type ReactNode } from 'react';

export interface WindowRange {
  readonly start: number;
  readonly end: number;
}

/** The rows to draw: the ones in view plus a few more on each side; `end` is exclusive. */
export function windowRange(
  count: number,
  rowHeight: number,
  height: number,
  scrollTop: number,
  overscan = 5,
): WindowRange {
  const first = Math.floor(scrollTop / rowHeight);
  const last = Math.ceil((scrollTop + height) / rowHeight);
  return { start: Math.max(0, first - overscan), end: Math.min(count, last + overscan) };
}

/** The scroll position that brings the row into view with the least movement. */
export function scrollToReveal(index: number, rowHeight: number, height: number, scrollTop: number): number {
  const top = index * rowHeight;
  if (top < scrollTop) return top;
  const bottom = top + rowHeight;
  return bottom > scrollTop + height ? bottom - height : scrollTop;
}

export interface VirtualListProps<T> {
  readonly label: string;
  readonly role: 'tree' | 'list';
  readonly items: readonly T[];
  readonly rowHeight: number;
  readonly height: number;
  /** A row whose position must be visible, for keyboard navigation. */
  readonly reveal?: number | undefined;
  readonly rowKey: (item: T) => string;
  readonly renderRow: (item: T, index: number) => ReactNode;
}

/** A list that draws only the rows in view, so a collection of thousands of requests renders at once. */
export function VirtualList<T>({
  label,
  role,
  items,
  rowHeight,
  height,
  reveal,
  rowKey,
  renderRow,
}: VirtualListProps<T>): ReactNode {
  const count = items.length;
  const [scrollTop, setScrollTop] = useState(0);
  const [revealed, setRevealed] = useState<number | undefined>(undefined);
  const wanted = reveal === undefined ? scrollTop : scrollToReveal(reveal, rowHeight, height, scrollTop);
  if (reveal !== revealed) {
    setRevealed(reveal);
    if (wanted !== scrollTop) setScrollTop(wanted);
  }
  const { start, end } = windowRange(count, rowHeight, height, scrollTop);
  return (
    <div
      role={role}
      aria-label={label}
      style={{ height, overflowY: 'auto', position: 'relative' }}
      ref={(node) => {
        if (node !== null && node.scrollTop !== scrollTop) node.scrollTop = scrollTop;
      }}
      onScroll={(event) => {
        setScrollTop(event.currentTarget.scrollTop);
      }}
    >
      <div style={{ height: count * rowHeight, position: 'relative' }}>
        {items.slice(start, end).map((item, offset) => (
          <div
            key={rowKey(item)}
            role={role === 'list' ? 'listitem' : 'presentation'}
            style={{ position: 'absolute', top: (start + offset) * rowHeight, height: rowHeight, left: 0, right: 0 }}
          >
            {renderRow(item, start + offset)}
          </div>
        ))}
      </div>
    </div>
  );
}
