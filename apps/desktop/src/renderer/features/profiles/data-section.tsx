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
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  return (
    <form
      aria-label="Export profile"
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
      <p>The archive is encrypted. It opens with the password of this profile on any installation.</p>
      <Field
        id="settings-export-password"
        type="password"
        label="Password to export"
        value={password}
        error={undefined}
        onChange={setPassword}
      />
      <button type="submit">Export profile</button>
      {message === '' ? null : <span role="status">{message}</span>}
    </form>
  );
}

function DeleteForm({ username, api, onDeleted }: DataSectionProps): ReactNode {
  const [typed, setTyped] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  return (
    <form
      aria-label="Delete profile"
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
      <p>Deleting the profile removes all of its data from this computer. This cannot be undone.</p>
      <Field
        id="settings-delete-username"
        label={`Type ${username} to confirm`}
        value={typed}
        error={undefined}
        onChange={setTyped}
      />
      <Field
        id="settings-delete-password"
        type="password"
        label="Password to delete"
        value={password}
        error={undefined}
        onChange={setPassword}
      />
      <button type="submit" disabled={typed.trim().toLowerCase() !== username}>
        Delete profile
      </button>
      {message === '' ? null : <span role="status">{message}</span>}
    </form>
  );
}

/** Exporting the profile to an encrypted archive and deleting it with all of its data. */
export function DataSection(props: DataSectionProps): ReactNode {
  return (
    <section aria-label="Profile data" style={{ display: 'grid', gap: 'var(--space-2)' }}>
      <h3>Export</h3>
      <ExportForm api={props.api} />
      <h3>Delete</h3>
      <DeleteForm {...props} />
    </section>
  );
}
