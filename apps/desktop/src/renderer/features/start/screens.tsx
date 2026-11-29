import { Dialog } from '@api-client/ui';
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
      <h1 id="start-title">API Client</h1>
      <ProfileList profiles={profiles} selected={selected} onSelect={setSelected} />
      <p>Guest work is deleted when the session ends.</p>
      <button type="button" onClick={onContinue}>
        Continue as guest
      </button>
      <button type="button" disabled={signIn === undefined} onClick={signIn}>
        Sign in
      </button>
      <button type="button" onClick={onCreateProfile}>
        Create profile
      </button>
      <button
        type="button"
        onClick={() => {
          setImporting(true);
        }}
      >
        Import profile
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
  return (
    <Dialog title="Recover the last guest session?" onEscape={onDecline}>
      <p>API Client closed unexpectedly. You can recover your last guest session once; declining deletes it.</p>
      <button type="button" onClick={onRecover}>
        Recover
      </button>
      <button type="button" onClick={onDecline}>
        Delete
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
  return (
    <Dialog title="Close the guest session?" onEscape={onCancel}>
      <p>Your guest work is deleted when you close. Save it first by signing in or creating a profile, or export it.</p>
      <button type="button" onClick={onSignIn}>
        Sign in
      </button>
      <button type="button" onClick={onCreateProfile}>
        Create profile
      </button>
      <button type="button" disabled title="Available with import and export">
        Export
      </button>
      <button type="button" onClick={onDiscard}>
        Discard
      </button>
      <button type="button" data-autofocus onClick={onCancel}>
        Cancel
      </button>
    </Dialog>
  );
}
