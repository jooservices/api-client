import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import { Field } from './field.js';
import type { ImportFailure, ManageApi } from './manage-api.js';

const REASON: Readonly<Record<ImportFailure, string>> = {
  'invalid-archive': 'This file is not a profile archive of this version, or it was changed.',
  'wrong-password': 'Wrong password for this archive.',
  'username-taken': 'A profile with this username already exists here.',
  'already-exists': 'This profile already exists here.',
};

export interface ImportProfileDialogProps {
  readonly api: ManageApi;
  readonly onImported: () => void;
  readonly onCancel: () => void;
}

/** Recreates a profile from an exported archive file and the password of that profile. */
export function ImportProfileDialog({ api, onImported, onCancel }: ImportProfileDialogProps): ReactNode {
  const { t } = useI18n();
  const [archive, setArchive] = useState<string | undefined>(undefined);
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  return (
    <Dialog title={t('profiles.importTitle')} onEscape={onCancel}>
      <form
        style={{ display: 'grid', gap: 'var(--space-2)' }}
        onSubmit={(event) => {
          event.preventDefault();
          if (archive === undefined) return;
          void api.importProfile(archive, password).then((outcome) => {
            if (outcome.ok) onImported();
            else setMessage(REASON[outcome.reason]);
          });
        }}
      >
        <label htmlFor="import-file">{t('profiles.archiveFile')}</label>
        <input
          id="import-file"
          type="file"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) void file.text().then(setArchive);
          }}
        />
        <Field
          id="import-password"
          type="password"
          label={t('profiles.importArchivePassword')}
          value={password}
          error={undefined}
          onChange={setPassword}
        />
        {message === '' ? null : <span role="alert">{message}</span>}
        <button type="submit" disabled={archive === undefined}>
          {t('action.import')}
        </button>
        <button type="button" data-autofocus onClick={onCancel}>
          {t('action.cancel')}
        </button>
      </form>
    </Dialog>
  );
}
