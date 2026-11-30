import { createContext } from 'react';

/** Called by the pin selector of a collection after it changed, so the window shows the right environment. */
export const PinChanged = createContext<() => void>(() => undefined);
