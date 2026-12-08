import { useState, type ReactNode } from 'react';
import type { CookiesApi } from '../features/cookies/api.js';
import { CookiesManager } from '../features/cookies/cookies-manager.js';
import type { FooterHandler } from './footer-commands.js';

/** What the window needs for the cookie manager: the calls and the workspace whose jar it shows. */
export interface CookiesSupport {
  readonly api: CookiesApi;
  readonly workspaceId: string | undefined;
}

export interface CookiesDialogControl {
  /** The footer command that opens Manage Cookies; undefined when the window has none, so the item stays hidden. */
  readonly handler: FooterHandler | undefined;
  /** The dialog when it is open. */
  readonly dialog: ReactNode;
}

/** The cookie manager of a window: its footer command, whether the dialog is open and the dialog itself. */
export function useCookiesDialog(support: CookiesSupport | undefined): CookiesDialogControl {
  const [isOpen, setOpen] = useState(false);
  return {
    handler:
      support === undefined
        ? undefined
        : {
            pressed: isOpen,
            run: () => {
              setOpen(true);
            },
          },
    dialog:
      isOpen && support !== undefined ? (
        <CookiesManager
          api={support.api}
          workspaceId={support.workspaceId}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null,
  };
}
