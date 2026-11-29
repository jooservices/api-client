import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ConsoleApi, ConsoleListing, ConsoleView } from './api.js';

/** How often the open console asks the main process for new requests. */
const POLL_MS = 1000;

const EMPTY: ConsoleListing = { views: [], dropped: 0 };

export interface ConsoleState {
  readonly views: readonly ConsoleView[];
  readonly dropped: number;
  readonly showRaw: boolean;
}

export interface ConsoleActions {
  readonly clear: () => void;
  /** Shows the real values of every entry; the window asks the user first. */
  readonly showRawValues: () => void;
  /** Masks the values again and forgets the real ones. */
  readonly hideRawValues: () => void;
}

/** The requests of the console, kept fresh while it is open, with the real values on demand. */
export function useConsole(api: ConsoleApi, refreshKey: number): readonly [ConsoleState, ConsoleActions] {
  const [listing, setListing] = useState<ConsoleListing>(EMPTY);
  const [rawViews, setRawViews] = useState<ReadonlyMap<string, ConsoleView>>(new Map());
  const [showRaw, setShowRaw] = useState(false);
  const refresh = useCallback(async (): Promise<void> => {
    setListing(await api.list());
  }, [api]);
  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, POLL_MS);
    return () => {
      clearInterval(timer);
    };
  }, [refresh, refreshKey]);
  useEffect(() => {
    const missing = listing.views.filter((view) => !rawViews.has(view.entry.id));
    if (!showRaw || missing.length === 0) return undefined;
    let cancelled = false;
    void Promise.all(missing.map((view) => api.raw(view.entry.id))).then((found) => {
      if (cancelled) return;
      const known = found.filter((view): view is ConsoleView => view !== undefined);
      setRawViews(
        (previous) => new Map([...previous, ...known.map((view): [string, ConsoleView] => [view.entry.id, view])]),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [api, listing, rawViews, showRaw]);
  const views = useMemo(
    () => (showRaw ? listing.views.map((view) => rawViews.get(view.entry.id) ?? view) : listing.views),
    [listing, rawViews, showRaw],
  );
  const clear = useCallback((): void => {
    void api.clear().then(() => {
      setRawViews(new Map());
      return refresh();
    });
  }, [api, refresh]);
  const showRawValues = useCallback((): void => {
    setShowRaw(true);
  }, []);
  const hideRawValues = useCallback((): void => {
    setShowRaw(false);
    setRawViews(new Map());
  }, []);
  return [
    { views, dropped: listing.dropped, showRaw },
    { clear, showRawValues, hideRawValues },
  ];
}
