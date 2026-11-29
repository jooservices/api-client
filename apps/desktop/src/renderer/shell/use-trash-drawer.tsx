import { useState, type ReactNode } from 'react';
import type { ChangelogApi } from '../features/changelog/api.js';
import { TrashDrawer } from '../features/changelog/trash-drawer.js';
import type { FooterHandler } from './footer-commands.js';

/** What the window needs for the trash: the calls, the workspace and what to refresh after a recovery. */
export interface TrashSupport {
  readonly api: ChangelogApi;
  readonly workspaceId: string | undefined;
  /** Any value that changes whenever the tree of collections changes. */
  readonly refreshOn: unknown;
  readonly onRecovered: () => void;
}

export interface TrashDrawerControl {
  /** The footer command that toggles the trash; undefined when the window has none, so the item stays hidden. */
  readonly handler: FooterHandler | undefined;
  /** The drawer when it is open. */
  readonly drawer: ReactNode;
}

/** The trash of a window: its footer command, whether the drawer is open and the drawer itself. */
export function useTrashDrawer(support: TrashSupport | undefined): TrashDrawerControl {
  const [isOpen, setOpen] = useState(false);
  return {
    handler:
      support === undefined
        ? undefined
        : {
            pressed: isOpen,
            run: () => {
              setOpen(!isOpen);
            },
          },
    drawer:
      isOpen && support !== undefined ? (
        <TrashDrawer
          api={support.api}
          workspaceId={support.workspaceId}
          refreshOn={support.refreshOn}
          onRecovered={support.onRecovered}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null,
  };
}
