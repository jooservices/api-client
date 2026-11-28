import { useEffect, useState } from 'react';

export const COMPACT_QUERY = '(max-width: 760px)';

/** True while the window is narrow enough that tab rows collapse into dropdowns. */
export function useCompact(): boolean {
  const [compact, setCompact] = useState(() => window.matchMedia(COMPACT_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(COMPACT_QUERY);
    const listener = (event: MediaQueryListEvent): void => {
      setCompact(event.matches);
    };
    query.addEventListener('change', listener);
    return () => {
      query.removeEventListener('change', listener);
    };
  }, []);
  return compact;
}
