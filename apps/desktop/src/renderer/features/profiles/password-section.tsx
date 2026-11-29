import { useState, type ReactNode } from 'react';
import { Field } from './field.js';
import type { ManageApi } from './manage-api.js';
import { refusalMessage } from './refusal.js';

export interface PasswordSectionProps {
  readonly api: ManageApi;
  /** Called with the new recovery key when the user regenerates it; the caller shows it once. */
  readonly onRecoveryKey: (recoveryKey: string) => void;
}

/** Changing the password and regenerating the recovery key; both ask for the current password. */
export function PasswordSection({ api, onRecoveryKey }: PasswordSectionProps): ReactNode {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [message, setMessage] = useState('');
  const [keyPassword, setKeyPassword] = useState('');
  const [keyMessage, setKeyMessage] = useState('');
  return (
    <section aria-label="Password and recovery key" style={{ display: 'grid', gap: 'var(--space-2)' }}>
      <h3>Password</h3>
      <form
        style={{ display: 'grid', gap: 'var(--space-2)' }}
        onSubmit={(event) => {
          event.preventDefault();
          void api.changePassword(current, next).then((outcome) => {
            if (outcome.ok) {
              setMessage('Password changed.');
              setCurrent('');
              setNext('');
              return;
            }
            setMessage(outcome.reason === 'weak-password' ? outcome.problem : refusalMessage(outcome));
          });
        }}
      >
        <Field
          id="settings-current"
          type="password"
          label="Current password"
          value={current}
          error={undefined}
          onChange={setCurrent}
        />
        <Field
          id="settings-next"
          type="password"
          label="New password"
          value={next}
          error={undefined}
          onChange={setNext}
        />
        <button type="submit">Change password</button>
        {message === '' ? null : <span role="status">{message}</span>}
      </form>
      <h3>Recovery key</h3>
      <form
        style={{ display: 'grid', gap: 'var(--space-2)' }}
        onSubmit={(event) => {
          event.preventDefault();
          void api.regenerateRecoveryKey(keyPassword).then((outcome) => {
            if (outcome.ok) {
              setKeyMessage('');
              setKeyPassword('');
              onRecoveryKey(outcome.recoveryKey);
              return;
            }
            setKeyMessage(refusalMessage(outcome));
          });
        }}
      >
        <p>A new recovery key replaces the old one; the old key stops working.</p>
        <Field
          id="settings-key-password"
          type="password"
          label="Password to regenerate"
          value={keyPassword}
          error={undefined}
          onChange={setKeyPassword}
        />
        <button type="submit">Regenerate recovery key</button>
        {keyMessage === '' ? null : <span role="status">{keyMessage}</span>}
      </form>
    </section>
  );
}
