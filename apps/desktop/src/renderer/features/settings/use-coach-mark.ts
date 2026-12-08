import { useCallback, useEffect, useState } from 'react';
import type { AppSettingsApi } from './api.js';

/** The profile setting that remembers the first-start coach mark was dismissed. */
export const COACH_SEARCH_KEY = 'coach.search';

export interface CoachMarkControl {
  /** True from the moment the settings say it was never dismissed; false while loading, on a failure and afterwards. */
  readonly visible: boolean;
  /** Hides the mark now and remembers it in the profile, so it does not return at the next start. */
  readonly dismiss: () => void;
}

/** The first-start coach mark that points to the search shortcut: shown once, until it is dismissed (BR FR-UX-01-8). */
export function useCoachMark(api: AppSettingsApi | undefined): CoachMarkControl {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (api === undefined) return undefined;
    let current = true;
    api.load().then(
      (settings) => {
        if (current) setVisible(settings.values[COACH_SEARCH_KEY] !== true);
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api]);
  const dismiss = useCallback((): void => {
    setVisible(false);
    api?.update(COACH_SEARCH_KEY, true).then(
      () => undefined,
      () => undefined,
    );
  }, [api]);
  return { visible, dismiss };
}
