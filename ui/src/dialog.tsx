import type { ReactNode } from 'react';

export interface DialogProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly onEscape: () => void;
}

/** Focuses the element marked `data-autofocus`, else the first enabled button; React calls it with null on unmount. */
export function focusInitial(root: HTMLElement | null): void {
  if (root === null) return;
  const target =
    root.querySelector<HTMLElement>('[data-autofocus]') ?? root.querySelector<HTMLElement>('button:not(:disabled)');
  target?.focus();
}

/** A modal dialog: it takes the focus when it opens and Escape closes it. */
export function Dialog({ title, children, onEscape }: DialogProps): ReactNode {
  return (
    <div
      role="presentation"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onEscape();
      }}
    >
      <div
        ref={focusInitial}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          position: 'fixed',
          // Above the editors of the window, whose layers would otherwise take the clicks meant for the dialog.
          zIndex: 1000,
          overflow: 'auto',
          inset: '20% 25%',
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          padding: 'var(--space-4)',
        }}
      >
        <h2 style={{ marginTop: 0 }}>{title}</h2>
        {children}
      </div>
    </div>
  );
}
