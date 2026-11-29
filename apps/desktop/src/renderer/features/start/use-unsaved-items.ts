import { useEffect, useState } from 'react';
import type { SessionApi } from './api.js';

export const UNSAVED_REFRESH_MS = 2000;

/**
 * How many items the guest session holds, read now and then while the window is open so the chip follows the work.
 * A failed read keeps the last number; nothing is read when `enabled` is false.
 */
export function useUnsavedItems(session: Pick<SessionApi, 'unsavedItems'>, enabled: boolean): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const read = (): void => {
      session.unsavedItems().then(
        (next) => {
          if (active) setCount(next);
        },
        () => undefined,
      );
    };
    read();
    const timer = setInterval(read, UNSAVED_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [session, enabled]);
  return count;
}
