import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { ProfileSummary } from '../profiles/api.js';
import { ImportProfileDialog } from '../profiles/import-profile-dialog.js';
import type { ManageApi } from '../profiles/manage-api.js';
import { ProfileList } from '../profiles/profile-list.js';

export interface StartScreenProps {
  readonly profiles: readonly ProfileSummary[];
  readonly onContinue: () => void;
  readonly onCreateProfile: () => void;
  readonly onSignIn: (profileId: string) => void;
  readonly manage: ManageApi;
  /** A profile was imported from an archive: the list of profiles is read again. */
  readonly onImported: () => void;
}

/** The first screen: existing profiles (the default one selected), Sign in, Continue as guest and Create profile. */
export function StartScreen({
  profiles,
  onContinue,
  onCreateProfile,
  onSignIn,
  manage,
  onImported,
}: StartScreenProps): ReactNode {
  const { t } = useI18n();
  const [importing, setImporting] = useState(false);
  const [selected, setSelected] = useState(profiles.find((profile) => profile.isDefault === true)?.id);
  const signIn =
    selected === undefined
      ? undefined
      : (): void => {
          onSignIn(selected);
        };
  return (
    <main
      aria-labelledby="start-title"
      style={{ maxWidth: 560, margin: '10vh auto', display: 'grid', gap: 'var(--space-3)' }}
    >
      <h1 id="start-title">{t('app.title')}</h1>
      <ProfileList profiles={profiles} selected={selected} onSelect={setSelected} />
      <p>{t('start.guestNotice')}</p>
      <button type="button" onClick={onContinue}>
        {t('start.continueAsGuest')}
      </button>
      <button type="button" disabled={signIn === undefined} onClick={signIn}>
        {t('action.signIn')}
      </button>
      <button type="button" onClick={onCreateProfile}>
        {t('action.createProfile')}
      </button>
      <button
        type="button"
        onClick={() => {
          setImporting(true);
        }}
      >
        {t('profiles.importProfile')}
      </button>
      {importing ? (
        <ImportProfileDialog
          api={manage}
          onImported={() => {
            setImporting(false);
            onImported();
          }}
          onCancel={() => {
            setImporting(false);
          }}
        />
      ) : null}
    </main>
  );
}

export function RecoveryPrompt({
  onRecover,
  onDecline,
}: {
  readonly onRecover: () => void;
  readonly onDecline: () => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <Dialog title={t('recovery.title')} onEscape={onDecline}>
      <p>{t('recovery.message')}</p>
      <button type="button" onClick={onRecover}>
        {t('recovery.recover')}
      </button>
      <button type="button" onClick={onDecline}>
        {t('action.delete')}
      </button>
    </Dialog>
  );
}

export function CloseDialog({
  onCancel,
  onDiscard,
  onSignIn,
  onCreateProfile,
}: {
  readonly onCancel: () => void;
  readonly onDiscard: () => void;
  readonly onSignIn: () => void;
  readonly onCreateProfile: () => void;
}): ReactNode {
  const { t } = useI18n();
  return (
    <Dialog title={t('guest.close.title')} onEscape={onCancel}>
      <p>{t('guest.close.message')}</p>
      <button type="button" onClick={onSignIn}>
        {t('action.signIn')}
      </button>
      <button type="button" onClick={onCreateProfile}>
        {t('action.createProfile')}
      </button>
      <button type="button" disabled title={t('guest.close.exportHint')}>
        {t('action.export')}
      </button>
      <button type="button" onClick={onDiscard}>
        {t('action.discard')}
      </button>
      <button type="button" data-autofocus onClick={onCancel}>
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}
