import { DraftJournal, JOURNAL_INTERVAL_MS, type JournalTimer } from '@api-client/requests';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { serializeLayout, type Layout } from './layout.js';

export const SAVE_DELAY_MS = JOURNAL_INTERVAL_MS;

const timer: JournalTimer = {
  set: (action, delayMs) => setTimeout(action, delayMs),
  clear: (handle) => {
    clearTimeout(handle as ReturnType<typeof setTimeout>);
  },
};

/**
 * Remembers the tabs, the unsaved edits and the workspace of a signed-in profile: the newest state is written every few
 * seconds while it changes, and at once when the window loses the focus or is hidden, so that a crash loses almost
 * nothing. Returns the function that receives the tabs of the window.
 */
export function useLayoutSaver(
  enabled: boolean,
  workspaceId: string | undefined,
  save: (layout: string) => void,
): (tabs: Layout) => void {
  const journal = useMemo(() => new DraftJournal(save, timer), [save]);
  const latest = useRef<Layout | undefined>(undefined);
  const record = useCallback((): void => {
    if (!enabled || latest.current === undefined) return;
    journal.record(serializeLayout(latest.current, workspaceId));
  }, [enabled, workspaceId, journal]);
  useEffect(() => {
    record();
    return () => {
      journal.discard();
    };
  }, [record, journal]);
  useEffect(() => {
    if (!enabled) return undefined;
    const flush = (): void => {
      journal.flush();
    };
    const hidden = (): void => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('blur', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('blur', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hidden);
    };
  }, [enabled, journal]);
  return useCallback(
    (tabs: Layout): void => {
      latest.current = tabs;
      record();
    },
    [record],
  );
}
