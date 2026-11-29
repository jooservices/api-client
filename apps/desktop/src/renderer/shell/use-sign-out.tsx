import type { HttpRequest } from '@api-client/requests';
import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { AccountMenu } from './account-menu.js';
import { layoutOf } from './layout.js';
import { SavePrompt } from './save-prompt.js';
import type { CloseAnswer, TabState } from './tab-store.js';

/** Signing out with unsaved tabs: keep them for the next sign-in, drop the unsaved edits, or stay signed in. */
function SignOutQuestion({ onAnswer }: { readonly onAnswer: (a: CloseAnswer) => void }): ReactNode {
  const { t } = useI18n();
  return <SavePrompt title={t('signOut.unsavedTitle')} message={t('signOut.unsavedMessage')} onAnswer={onAnswer} />;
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
