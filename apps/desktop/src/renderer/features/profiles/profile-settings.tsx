import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { SessionSnapshot } from '../start/api.js';
import { DataSection } from './data-section.js';
import type { ManageApi } from './manage-api.js';
import { PasswordSection } from './password-section.js';
import { ProfileFieldsSection } from './profile-fields-section.js';
import { RecoveryKeyDialog } from './recovery-key-dialog.js';
import { SessionsSection } from './sessions-section.js';

export interface ProfileSettingsProps {
  readonly profile: NonNullable<SessionSnapshot['profile']>;
  readonly api: ManageApi;
  readonly copy: (text: string) => Promise<void>;
  readonly onClose: () => void;
  /** The profile fields changed: the session shows the new snapshot. */
  readonly onSnapshot: (snapshot: SessionSnapshot) => void;
  /** The profile was deleted or its window session ended: the window returns to the start screen. */
  readonly onGone: () => void;
}

/** The settings of the signed in profile: its fields, password, recovery key, export, deletion and sessions. */
export function ProfileSettings({ profile, api, copy, onClose, onSnapshot, onGone }: ProfileSettingsProps): ReactNode {
  const { t } = useI18n();
  const [recoveryKey, setRecoveryKey] = useState<string | undefined>(undefined);
  if (recoveryKey !== undefined) {
    return (
      <RecoveryKeyDialog
        recoveryKey={recoveryKey}
        copy={copy}
        onSaved={() => {
          setRecoveryKey(undefined);
        }}
      />
    );
  }
  return (
    <Dialog title={t('profiles.settingsTitle')} onEscape={onClose}>
      <ProfileFieldsSection profile={profile} api={api} onSnapshot={onSnapshot} />
      <PasswordSection api={api} onRecoveryKey={setRecoveryKey} />
      <DataSection username={profile.username ?? ''} api={api} onDeleted={onGone} />
      <SessionsSection api={api} onSignedOut={onGone} />
      <button type="button" data-autofocus onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
