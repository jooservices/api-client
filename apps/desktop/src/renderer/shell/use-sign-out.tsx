import type { HttpRequest } from '@api-client/requests';
import { Dialog } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { AccountMenu } from './account-menu.js';
import { layoutOf } from './layout.js';
import type { CloseAnswer, TabState } from './tab-store.js';

/** Signing out with unsaved tabs: keep them for the next sign-in, drop the unsaved edits, or stay signed in. */
function SignOutQuestion({ onAnswer }: { readonly onAnswer: (a: CloseAnswer) => void }): ReactNode {
  return (
    <Dialog
      title="Sign out with unsaved changes?"
      onEscape={() => {
        onAnswer('cancel');
      }}
    >
      <p>Some tabs have unsaved changes.</p>
      <button
        type="button"
        onClick={() => {
          onAnswer('save');
        }}
      >
        Save
      </button>
      <button
        type="button"
        onClick={() => {
          onAnswer('discard');
        }}
      >
        Don&apos;t save
      </button>
      <button
        type="button"
        data-autofocus
        onClick={() => {
          onAnswer('cancel');
        }}
      >
        Cancel
      </button>
    </Dialog>
  );
}

export interface SignOut {
  /** Starts signing out: at once when no tab has unsaved edits, otherwise after the question. */
  readonly request: () => void;
  /** The question about unsaved tabs while it is open. */
  readonly question: ReactNode;
}

/** Signing out of a profile: the layout to remember depends on the answer about unsaved tabs. */
export function useSignOut(
  state: TabState,
  drafts: Readonly<Record<string, HttpRequest>>,
  account: AccountMenu | undefined,
): SignOut {
  const [asking, setAsking] = useState(false);
  return {
    request: () => {
      if (state.tabs.some((tab) => tab.dirty)) setAsking(true);
      else account?.onSignOut(layoutOf(state, drafts, undefined, true));
    },
    question:
      asking && account !== undefined ? (
        <SignOutQuestion
          onAnswer={(answer) => {
            setAsking(false);
            if (answer !== 'cancel') account.onSignOut(layoutOf(state, drafts, undefined, answer === 'save'));
          }}
        />
      ) : null,
  };
}
