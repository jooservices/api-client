import { useEffect, useRef, type ReactNode } from 'react';

/** How long a toast stays when it is not dismissed (FR-UX-01-7). */
export const TOAST_DURATION_MS = 8000;

export interface ToastProps {
  /** The note, for example `Deleted "Orders"`. */
  readonly message: string;
  /** The label of the one action, for example `Undo`. */
  readonly actionLabel: string;
  readonly onAction: () => void;
  /** Called once the time is over; the owner of the toast removes it. */
  readonly onDismiss: () => void;
  readonly durationMs?: number;
}

/** A short note with one action that goes away by itself; a new message starts the time again. */
export function Toast({
  message,
  actionLabel,
  onAction,
  onDismiss,
  durationMs = TOAST_DURATION_MS,
}: ToastProps): ReactNode {
  // The latest callback is kept in a ref so that a re-render of the owner does not restart the time.
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  useEffect(() => {
    const timer = setTimeout(() => {
      dismiss.current();
    }, durationMs);
    return () => {
      clearTimeout(timer);
    };
  }, [message, durationMs]);
  return (
    <p role="status" aria-live="polite">
      {message}{' '}
      <button type="button" onClick={onAction}>
        {actionLabel}
      </button>
    </p>
  );
}
