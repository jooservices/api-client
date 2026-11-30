import { useCallback, useEffect, useState } from 'react';

const STEP = 0.1;
const MIN = 0.5;
const MAX = 3;

export interface Zoom {
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly reset: () => void;
}

/** The size of the whole window, 50 to 300 percent in steps of 10; the factor is applied to the document. */
export function useZoom(): Zoom {
  const [factor, setFactor] = useState(1);
  useEffect(() => {
    document.documentElement.style.zoom = String(factor);
  }, [factor]);
  const change = useCallback((delta: number): void => {
    setFactor((current) => Math.min(MAX, Math.max(MIN, Math.round((current + delta) * 10) / 10)));
  }, []);
  return {
    zoomIn: useCallback(() => {
      change(STEP);
    }, [change]),
    zoomOut: useCallback(() => {
      change(-STEP);
    }, [change]),
    reset: useCallback(() => {
      setFactor(1);
    }, []),
  };
}
