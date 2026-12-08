import type { ReactNode } from 'react';

export interface CoachMarkProps {
  /** What the mark points to, for example `Press Ctrl+K to search everything.` */
  readonly message: string;
  /** The label of the one button, for example `Got it`. */
  readonly dismissLabel: string;
  readonly onDismiss: () => void;
}

/** A hint shown once at first start; it stays until the user dismisses it (BR FR-UX-01-8). */
export function CoachMark({ message, dismissLabel, onDismiss }: CoachMarkProps): ReactNode {
  return (
    <p role="note" data-testid="coach-mark">
      {message}{' '}
      <button type="button" onClick={onDismiss}>
        {dismissLabel}
      </button>
    </p>
  );
}
