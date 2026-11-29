import type { MenuItem } from '@api-client/ui';
import type { Layout } from './layout.js';

/** What the profile menu does for a signed-in profile; a guest has no account menu. */
export interface AccountMenu {
  readonly staySignedIn: boolean;
  /** Idle minutes before the profile locks, or none (the default). */
  readonly autoLockMinutes: number | undefined;
  readonly onProfileSettings: () => void;
  readonly onLock: () => void;
  /** Signs out with the layout to remember; the window has asked about unsaved tabs first. */
  readonly onSignOut: (layout: Layout) => void;
  readonly onStaySignedIn: (enabled: boolean) => void;
  readonly onAutoLock: (minutes: number | undefined) => void;
}

const AUTO_LOCK_CHOICES: readonly (number | undefined)[] = [undefined, 1, 5, 15, 30, 60];

const choiceLabel = (minutes: number | undefined): string =>
  minutes === undefined ? 'Off' : `${String(minutes)} ${minutes === 1 ? 'minute' : 'minutes'}`;

/** The items of the profile menu: profile settings, lock, sign out, switch profile, stay signed in and the automatic lock. */
function accountItems(account: AccountMenu, requestSignOut: () => void): MenuItem[] {
  return [
    { label: 'Profile settings', onSelect: account.onProfileSettings },
    { label: 'Lock', onSelect: account.onLock },
    { label: 'Sign out', onSelect: requestSignOut },
    { label: 'Switch profile', onSelect: requestSignOut },
    {
      label: `Stay signed in: ${account.staySignedIn ? 'on' : 'off'}`,
      onSelect: () => {
        account.onStaySignedIn(!account.staySignedIn);
      },
    },
    ...AUTO_LOCK_CHOICES.map((minutes): MenuItem => ({
      label: `Automatic lock: ${account.autoLockMinutes === minutes ? '✓ ' : ''}${choiceLabel(minutes)}`,
      onSelect: () => {
        account.onAutoLock(minutes);
      },
    })),
  ];
}

/** The profile menu of the header: the account items of a signed-in profile, or the unavailable ones of a guest. */
export function profileItems(account: AccountMenu | undefined, requestSignOut: () => void): MenuItem[] {
  return account === undefined
    ? [
        { label: 'Sign in', disabled: true },
        { label: 'Create profile', disabled: true },
      ]
    : accountItems(account, requestSignOut);
}
