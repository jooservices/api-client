import { useId, useState, type ReactNode } from 'react';
import { useI18n } from './i18n.js';

export interface PopoverProps {
  /** What is always visible (a status, a time, a size). */
  readonly summary: ReactNode;
  /** The accessible name of the details. */
  readonly label: string;
  readonly children: ReactNode;
}

/** Details that show on hover or focus and stay open after a click, closing on the next click. */
export function Popover({ summary, label, children }: PopoverProps): ReactNode {
  const { t } = useI18n();
  const id = useId();
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const labelId = `${id}-label`;
  const summaryId = `${id}-summary`;
  const sameText = summary === label;
  return (
    <details open={hover || pinned} style={{ position: 'relative', display: 'inline-block' }}>
      <summary
        aria-labelledby={sameText ? summaryId : `${labelId} ${summaryId}`}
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
        {sameText ? null : (
          <span id={labelId} className="visually-hidden">
            {label}:{' '}
          </span>
        )}
        <span id={summaryId}>{summary}</span>
      </summary>
      <section
        aria-label={t('popover.details', { label })}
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
