import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import type { CreateInput, FormCheck, ProfileForm } from './api.js';

export interface CreateProfileFormProps {
  readonly check: (form: ProfileForm) => Promise<FormCheck>;
  /** Reasons returned by the main process when the submitted form was refused. */
  readonly serverErrors: Readonly<Record<string, string>>;
  readonly onSubmit: (input: CreateInput) => void;
  readonly onBack: () => void;
}

const STRENGTH_LABELS = ['Empty', 'Weak', 'Fair', 'Good', 'Strong'] as const;

const EMPTY_CHECK: FormCheck = { errors: {}, strength: 0 };

function readAvatar(file: File | undefined, done: (avatar: string | undefined) => void): void {
  if (file === undefined) {
    done(undefined);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    done(reader.result as string);
  };
  reader.readAsDataURL(file);
}

function Field(props: {
  readonly id: string;
  readonly label: string;
  readonly type?: string;
  readonly value: string;
  readonly error: string | undefined;
  readonly onChange: (value: string) => void;
}): ReactNode {
  return (
    <div style={{ display: 'grid', gap: 'var(--space-1)' }}>
      <label htmlFor={props.id}>{props.label}</label>
      <input
        id={props.id}
        type={props.type ?? 'text'}
        value={props.value}
        aria-invalid={props.error !== undefined}
        aria-describedby={props.error === undefined ? undefined : `${props.id}-error`}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
      {props.error === undefined ? null : (
        <span id={`${props.id}-error`} role="alert">
          {props.error}
        </span>
      )}
    </div>
  );
}

/** The create-profile form: live reasons and password strength come from the main process while the user types. */
export function CreateProfileForm({ check, serverErrors, onSubmit, onBack }: CreateProfileFormProps): ReactNode {
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [avatar, setAvatar] = useState<string | undefined>(undefined);
  const [staySignedIn, setStaySignedIn] = useState(false);
  const [touched, setTouched] = useState<readonly string[]>([]);
  const [checked, setChecked] = useState<FormCheck>(EMPTY_CHECK);

  // Answers come back in the order of the requests (the main process answers each check at once), so the last wins.
  useEffect(() => {
    void check({ displayName, username, password, avatar }).then(setChecked);
  }, [check, displayName, username, password, avatar]);

  const touch = (name: string): void => {
    setTouched((names) => (names.includes(name) ? names : [...names, name]));
  };
  const errorOf = (name: string): string | undefined =>
    touched.includes(name) ? (checked.errors[name] ?? serverErrors[name]) : serverErrors[name];
  const mismatch =
    confirmation !== password && touched.includes('confirmation') ? 'Passwords do not match.' : undefined;
  const invalid = Object.keys(checked.errors).length > 0 || confirmation !== password;

  return (
    <main aria-labelledby="create-profile-title" style={{ maxWidth: 480, margin: '6vh auto' }}>
      <h1 id="create-profile-title">Create profile</h1>
      <form
        style={{ display: 'grid', gap: 'var(--space-3)' }}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ displayName, username, password, avatar, staySignedIn });
        }}
      >
        <Field
          id="display-name"
          label="Display name"
          value={displayName}
          error={errorOf('displayName')}
          onChange={(value) => {
            touch('displayName');
            setDisplayName(value);
          }}
        />
        <Field
          id="username"
          label="Username"
          value={username}
          error={errorOf('username')}
          onChange={(value) => {
            touch('username');
            setUsername(value);
          }}
        />
        <Field
          id="password"
          label="Password"
          type="password"
          value={password}
          error={errorOf('password')}
          onChange={(value) => {
            touch('password');
            setPassword(value);
          }}
        />
        <div>
          <meter aria-label="Password strength" min={0} max={4} value={checked.strength} />{' '}
          <span>{STRENGTH_LABELS[checked.strength] ?? STRENGTH_LABELS[0]}</span>
        </div>
        <Field
          id="confirmation"
          label="Confirm password"
          type="password"
          value={confirmation}
          error={mismatch}
          onChange={(value) => {
            touch('confirmation');
            setConfirmation(value);
          }}
        />
        <div style={{ display: 'grid', gap: 'var(--space-1)' }}>
          <label htmlFor="avatar">Avatar (optional)</label>
          <input
            id="avatar"
            type="file"
            accept="image/*"
            onChange={(event: ChangeEvent<HTMLInputElement>) => {
              touch('avatar');
              readAvatar(event.target.files?.[0], setAvatar);
            }}
          />
          {errorOf('avatar') === undefined ? null : <span role="alert">{errorOf('avatar')}</span>}
        </div>
        <label>
          <input
            type="checkbox"
            checked={staySignedIn}
            onChange={(event) => {
              setStaySignedIn(event.target.checked);
            }}
          />{' '}
          Stay signed in on this computer
        </label>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button type="submit" disabled={invalid}>
            Create profile
          </button>
          <button type="button" onClick={onBack}>
            Back
          </button>
        </div>
      </form>
    </main>
  );
}
