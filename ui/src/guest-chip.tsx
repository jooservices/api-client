import type { ReactNode } from 'react';
import { MenuButton, type MenuItem } from './menu.js';

export interface GuestChipProps {
  /** How many items the guest session holds. */
  readonly count: number;
  readonly onCreateProfile: () => void;
  readonly onSignIn: () => void;
}

/** The text of the chip: "Guest · 3 unsaved items". */
export function guestChipText(count: number): string {
  return `Guest · ${String(count)} unsaved ${count === 1 ? 'item' : 'items'}`;
}

/** The chip in the header of a guest session; its menu offers the ways to keep the work. */
export function GuestChip({ count, onCreateProfile, onSignIn }: GuestChipProps): ReactNode {
  const items: readonly MenuItem[] = [
    { label: 'Create profile', onSelect: onCreateProfile },
    { label: 'Sign in', onSelect: onSignIn },
    { label: 'Export', disabled: true },
  ];
  return (
    <MenuButton label={guestChipText(count)} items={items}>
      {guestChipText(count)}
    </MenuButton>
  );
}
