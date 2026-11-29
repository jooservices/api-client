import { useState, type ReactNode } from 'react';
import type { ConsoleApi } from '../features/console/api.js';
import { ConsoleDrawer } from '../features/console/console-drawer.js';
import type { FooterHandler } from './footer-commands.js';

export interface ConsoleDrawerControl {
  /** The footer command that toggles the console; undefined when the window has none, so the item stays hidden. */
  readonly handler: FooterHandler | undefined;
  /** Opens the console; undefined when the window has none, so that a button that needs it stays disabled. */
  readonly open: (() => void) | undefined;
  /** The drawer when it is open, refreshed whenever `refreshKey` changes. */
  readonly drawer: (refreshKey: number) => ReactNode;
}

/** The console of a window: its footer command, whether the drawer is open and the drawer itself. */
export function useConsoleDrawer(api: ConsoleApi | undefined): ConsoleDrawerControl {
  const [isOpen, setOpen] = useState(false);
  return {
    handler:
      api === undefined
        ? undefined
        : {
            pressed: isOpen,
            run: () => {
              setOpen(!isOpen);
            },
          },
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
