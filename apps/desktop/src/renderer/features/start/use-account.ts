import { useState } from 'react';
import type { AccountMenu } from '../../shell/account-menu.js';
import { serializeLayout } from '../../shell/layout.js';
import type { SessionApi, SessionSnapshot } from './api.js';
import type { SessionMachineEvent } from './machine.js';

const NO_KEYCHAIN = 'Stay signed in needs the keychain of this computer, which is not available.';

export interface Account {
  /** The profile menu of a signed-in profile; none for a guest. */
  readonly menu: AccountMenu | undefined;
  /** A message about the last setting that could not be applied, empty when there is none. */
  readonly notice: string;
}

/** What the profile menu does: lock, sign out with the layout to remember, stay signed in and the automatic lock. */
export function useAccount(input: {
  readonly signedIn: boolean;
  readonly snapshot: SessionSnapshot;
  readonly session: SessionApi;
  readonly send: (event: SessionMachineEvent) => void;
  readonly workspaceId: string | undefined;
  readonly lock: () => void;
  readonly openSettings: () => void;
}): Account {
  const { signedIn, snapshot, session, send, workspaceId, lock, openSettings } = input;
  const [notice, setNotice] = useState('');
  if (!signedIn) return { menu: undefined, notice };
  return {
    notice,
    menu: {
      staySignedIn: snapshot.staySignedIn === true,
      autoLockMinutes: snapshot.autoLockMinutes,
      onProfileSettings: openSettings,
      onLock: lock,
      onSignOut: (tabs) => {
        send({ type: 'SIGN_OUT', layout: serializeLayout(tabs, workspaceId) });
      },
      onStaySignedIn: (enabled) => {
        void session.setStaySignedIn(enabled).then((outcome) => {
          setNotice(outcome.ok ? '' : NO_KEYCHAIN);
          if (outcome.ok) send({ type: 'SNAPSHOT', snapshot: outcome.snapshot });
        });
      },
      onAutoLock: (minutes) => {
        void session.setAutoLock(minutes).then((next) => {
          send({ type: 'SNAPSHOT', snapshot: next });
        });
      },
    },
  };
}
