import { useEffect } from 'react';

const ACTIVITY = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'focus'] as const;

/** Calls `onIdle` when the user has not touched the window for `minutes`; nothing happens when `minutes` is none. */
export function useIdleLock(minutes: number | undefined, onIdle: () => void): void {
  useEffect(() => {
    if (minutes === undefined) return undefined;
    let timer = setTimeout(onIdle, minutes * 60_000);
    const touch = (): void => {
      clearTimeout(timer);
      timer = setTimeout(onIdle, minutes * 60_000);
    };
    for (const name of ACTIVITY) window.addEventListener(name, touch, true);
    return () => {
      clearTimeout(timer);
      for (const name of ACTIVITY) window.removeEventListener(name, touch, true);
    };
  }, [minutes, onIdle]);
}
