import type { ReactNode } from 'react';
import type { ManageApi } from '../profiles/manage-api.js';
import { ProfileSettings } from '../profiles/profile-settings.js';
import type { SessionSnapshot } from './api.js';

export interface SettingsOverlayProps {
  /** The user asked for the settings. */
  readonly open: boolean;
  /** Settings are shown only for a signed in profile that is not locked. */
  readonly available: boolean;
  readonly profile: SessionSnapshot['profile'];
  readonly api: ManageApi;
  readonly onClose: () => void;
  readonly onSnapshot: (snapshot: SessionSnapshot) => void;
  /** The profile was deleted or ended its own window session. */
  readonly onGone: () => void;
}

/** The profile settings dialog over the window; nothing is shown without a profile to manage. */
export function SettingsOverlay({
  open,
  available,
  profile,
  api,
  onClose,
  onSnapshot,
  onGone,
}: SettingsOverlayProps): ReactNode {
  if (!open || !available || profile === undefined) return null;
  return (
    <ProfileSettings
      profile={profile}
      api={api}
      copy={(text) => navigator.clipboard.writeText(text)}
      onClose={onClose}
      onSnapshot={onSnapshot}
      onGone={onGone}
    />
  );
}
