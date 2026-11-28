import { useState, type ReactNode } from 'react';

export interface PopoverProps {
  /** What is always visible (a status, a time, a size). */
  readonly summary: ReactNode;
  /** The accessible name of the details. */
  readonly label: string;
  readonly children: ReactNode;
}

/** Details that show on hover or focus and stay open after a click, closing on the next click. */
export function Popover({ summary, label, children }: PopoverProps): ReactNode {
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  return (
    <details open={hover || pinned} style={{ position: 'relative', display: 'inline-block' }}>
      <summary
        aria-label={label}
        onClick={(event) => {
          event.preventDefault();
          setPinned(!pinned);
        }}
        onMouseEnter={() => {
          setHover(true);
        }}
        onMouseLeave={() => {
          setHover(false);
        }}
        onFocus={() => {
          setHover(true);
        }}
        onBlur={() => {
          setHover(false);
        }}
        style={{ cursor: 'pointer', listStyle: 'none' }}
      >
        {summary}
      </summary>
      <section
        aria-label={`${label} details`}
        style={{
          position: 'absolute',
          zIndex: 10,
          minWidth: 260,
          padding: 'var(--space-3)',
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
        }}
      >
        {children}
      </section>
    </details>
  );
}
