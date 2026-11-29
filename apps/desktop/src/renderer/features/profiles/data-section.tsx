import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { SessionSnapshot } from '../start/api.js';
import { Field } from './field.js';
import type { ManageApi } from './manage-api.js';
import { refusalMessage } from './refusal.js';

export interface DataSectionProps {
  readonly username: string;
  readonly api: ManageApi;
  /** The profile was deleted: the window goes back to the start screen. */
  readonly onDeleted: (snapshot: SessionSnapshot) => void;
}

function ExportForm({ api }: { readonly api: ManageApi }): ReactNode {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  return (
    <form
      aria-label={t('profiles.exportProfile')}
      style={{ display: 'grid', gap: 'var(--space-2)' }}
      onSubmit={(event) => {
        event.preventDefault();
        void api.exportProfile(password).then((outcome) => {
          if (outcome.ok) {
            setMessage(`Exported to ${outcome.path}.`);
            setPassword('');
          } else {
            setMessage(outcome.reason === 'cancelled' ? 'Export cancelled.' : refusalMessage(outcome));
          }
        });
      }}
    >
      <p>{t('profiles.exportNote')}</p>
      <Field
        id="settings-export-password"
        type="password"
        label={t('profiles.exportPassword')}
        value={password}
        error={undefined}
        onChange={setPassword}
      />
      <button type="submit">{t('profiles.exportProfile')}</button>
      {message === '' ? null : <span role="status">{message}</span>}
    </form>
  );
}

function DeleteForm({ username, api, onDeleted }: DataSectionProps): ReactNode {
  const { t } = useI18n();
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  return (
    <form
      aria-label={t('profiles.deleteAccount')}
      style={{ display: 'grid', gap: 'var(--space-2)' }}
      onSubmit={(event) => {
        event.preventDefault();
        void api.remove(typed, password).then((outcome) => {
          if (outcome.ok) onDeleted(outcome.snapshot);
          else
            setMessage(
              outcome.reason === 'username-mismatch' ? 'The username does not match.' : refusalMessage(outcome),
            );
        });
      }}
    >
      <p>{t('profiles.deleteNote')}</p>
      <Field
        id="settings-delete-username"
        label={t('profiles.confirmDelete', { username })}
        value={typed}
        error={undefined}
        onChange={setTyped}
      />
      <Field
        id="settings-delete-password"
        type="password"
        label={t('profiles.deletePassword')}
        value={password}
        error={undefined}
        onChange={setPassword}
      />
      <button type="submit" disabled={typed.trim().toLowerCase() !== username}>
        {t('profiles.deleteAccount')}
      </button>
      {message === '' ? null : <span role="status">{message}</span>}
    </form>
  );
}

/** Exporting the profile to an encrypted archive and deleting it with all of its data. */
export function DataSection(props: DataSectionProps): ReactNode {
  const { t } = useI18n();
  return (
    <section aria-label={t('profiles.dataLabel')} style={{ display: 'grid', gap: 'var(--space-2)' }}>
      <h3>{t('profiles.exportAction')}</h3>
      <ExportForm api={props.api} />
      <h3>{t('profiles.deleteAction')}</h3>
      <DeleteForm {...props} />
    </section>
  );
}
