import { useState, type ReactNode } from 'react';
import type { ConsoleApi } from '../features/console/api.js';
import { ConsoleDrawer } from '../features/console/console-drawer.js';

export interface ConsoleDrawerControl {
  /** The Console button of the footer. */
  readonly button: ReactNode;
  /** Opens the console; undefined when the window has none, so that a button that needs it stays disabled. */
  readonly open: (() => void) | undefined;
  /** The drawer when it is open, refreshed whenever `refreshKey` changes. */
  readonly drawer: (refreshKey: number) => ReactNode;
}

/** The console of a window: its footer button, whether the drawer is open and the drawer itself. */
export function useConsoleDrawer(api: ConsoleApi | undefined): ConsoleDrawerControl {
  const [isOpen, setOpen] = useState(false);
  return {
    button: (
      <button
        type="button"
        aria-pressed={isOpen}
        disabled={api === undefined}
        onClick={() => {
          setOpen(!isOpen);
        }}
      >
        Console
      </button>
    ),
    open:
      api === undefined
        ? undefined
        : () => {
            setOpen(true);
          },
    drawer: (refreshKey) =>
      isOpen && api !== undefined ? (
        <ConsoleDrawer
          api={api}
          refreshKey={refreshKey}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null,
  };
}
