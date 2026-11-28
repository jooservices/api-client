import { useCallback, useEffect, useRef } from 'react';
import { serializeLayout, type Layout } from './layout.js';

export const SAVE_DELAY_MS = 400;

/**
 * Remembers the tabs and the workspace of a signed-in profile: a change is saved after a short pause, so that typing
 * does not write on every key. Returns the function that receives the tabs of the window.
 */
export function useLayoutSaver(
  enabled: boolean,
  workspaceId: string | undefined,
  save: (layout: string) => void,
): (tabs: Layout) => void {
  const latest = useRef<Layout | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const schedule = useCallback((): void => {
    if (!enabled || latest.current === undefined) return;
    const tabs = latest.current;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      save(serializeLayout(tabs, workspaceId));
    }, SAVE_DELAY_MS);
  }, [enabled, workspaceId, save]);
  useEffect(() => {
    schedule();
    return () => {
      clearTimeout(timer.current);
    };
  }, [schedule]);
  return useCallback(
    (tabs: Layout): void => {
      latest.current = tabs;
      schedule();
    },
    [schedule],
  );
}
