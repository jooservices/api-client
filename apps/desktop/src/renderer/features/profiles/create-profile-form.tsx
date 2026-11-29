import { useI18n } from '@api-client/ui';
import { useEffect, useState, type ChangeEvent, type ReactNode } from 'react';
import type { CreateInput, FormCheck, ProfileForm } from './api.js';
import { Field } from './field.js';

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

/** The create-profile form: live reasons and password strength come from the main process while the user types. */
export function CreateProfileForm({ check, serverErrors, onSubmit, onBack }: CreateProfileFormProps): ReactNode {
  const { t } = useI18n();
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
      <h1 id="create-profile-title">{t('action.createProfile')}</h1>
      <form
        style={{ display: 'grid', gap: 'var(--space-3)' }}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit({ displayName, username, password, avatar, staySignedIn });
        }}
      >
        <Field
          id="display-name"
          label={t('profiles.displayName')}
          value={displayName}
          error={errorOf('displayName')}
          onChange={(value) => {
            touch('displayName');
            setDisplayName(value);
          }}
        />
        <Field
          id="username"
          label={t('profiles.username')}
          value={username}
          error={errorOf('username')}
          onChange={(value) => {
            touch('username');
            setUsername(value);
          }}
        />
        <Field
          id="password"
          label={t('profiles.password')}
          type="password"
          value={password}
          error={errorOf('password')}
          onChange={(value) => {
            touch('password');
            setPassword(value);
          }}
        />
        <div>
          <meter aria-label={t('profiles.passwordStrength')} min={0} max={4} value={checked.strength} />{' '}
          <span>{STRENGTH_LABELS[checked.strength] ?? STRENGTH_LABELS[0]}</span>
        </div>
        <Field
          id="confirmation"
          label={t('profiles.confirmPassword')}
          type="password"
          value={confirmation}
          error={mismatch}
          onChange={(value) => {
            touch('confirmation');
            setConfirmation(value);
          }}
        />
        <div style={{ display: 'grid', gap: 'var(--space-1)' }}>
          <label htmlFor="avatar">{t('profiles.avatarOptional')}</label>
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
          {t('profiles.staySignedIn')}
        </label>
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button type="submit" disabled={invalid}>
            {t('action.createProfile')}
          </button>
          <button type="button" onClick={onBack}>
            {t('action.back')}
          </button>
        </div>
      </form>
    </main>
  );
}
