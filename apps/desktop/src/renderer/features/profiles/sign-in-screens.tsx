import { useEffect, useState, type ReactNode } from 'react';
import type { ResetOutcome, SignInRefusal } from '../start/api.js';
import { Field } from './field.js';
import type { ProfileSummary } from './api.js';

/** Seconds left of a delay; it counts down once a second and is 0 when there is no delay. */
function useCountdown(failure: SignInRefusal | undefined): number {
  const total = failure !== undefined && 'retryAfterSeconds' in failure ? failure.retryAfterSeconds : 0;
  const [seen, setSeen] = useState(failure);
  const [remaining, setRemaining] = useState(total);
  if (seen !== failure) {
    setSeen(failure);
    setRemaining(total);
  }
  const running = remaining > 0;
  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => {
      setRemaining((left) => Math.max(0, left - 1));
    }, 1000);
    return () => {
      clearInterval(timer);
    };
  }, [running, failure]);
  return remaining;
}

function seconds(count: number): string {
  return `${String(count)} second${count === 1 ? '' : 's'}`;
}

/** What the user is told about a refused password; the delay is shown while it lasts. */
function failureMessage(failure: SignInRefusal | undefined, remaining: number): string | undefined {
  if (failure === undefined) return undefined;
  if (failure.reason === 'unknown-profile') return 'This profile no longer exists.';
  const wait = remaining > 0 ? `Too many wrong passwords. Try again in ${seconds(remaining)}.` : '';
  if (failure.reason === 'delayed') return wait === '' ? 'You can try again now.' : wait;
  return wait === '' ? 'Wrong password.' : `Wrong password. ${wait}`;
}

interface PasswordFormProps {
  readonly title: string;
  readonly profile: ProfileSummary;
  readonly submitLabel: string;
  readonly failure: SignInRefusal | undefined;
  readonly onSubmit: (password: string) => void;
  readonly children: ReactNode;
}

function PasswordForm({ title, profile, submitLabel, failure, onSubmit, children }: PasswordFormProps): ReactNode {
  const [password, setPassword] = useState('');
  const remaining = useCountdown(failure);
  const message = failureMessage(failure, remaining);
  return (
    <main aria-labelledby="sign-in-title" style={{ maxWidth: 420, margin: '10vh auto' }}>
      <h1 id="sign-in-title">{title}</h1>
      <p>{profile.name}</p>
      <form
        style={{ display: 'grid', gap: 'var(--space-3)' }}
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit(password);
          setPassword('');
        }}
      >
        <Field
          id="sign-in-password"
          label="Password"
          type="password"
          value={password}
          error={message}
          onChange={setPassword}
        />
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button type="submit" disabled={remaining > 0 || password === ''}>
            {submitLabel}
          </button>
          {children}
        </div>
      </form>
    </main>
  );
}

/** Signing in to a profile with its password; wrong passwords are delayed after the fifth. */
export function SignInScreen(props: {
  readonly profile: ProfileSummary;
  readonly failure: SignInRefusal | undefined;
  readonly onSubmit: (password: string) => void;
  readonly onUseRecoveryKey: () => void;
  readonly onBack: () => void;
}): ReactNode {
  return (
    <PasswordForm title="Sign in" submitLabel="Sign in" {...props}>
      <button type="button" onClick={props.onUseRecoveryKey}>
        Use recovery key
      </button>
      <button type="button" onClick={props.onBack}>
        Back
      </button>
    </PasswordForm>
  );
}

/** A guest proves the password of the profile that will receive the session. */
export function SavePasswordScreen(props: {
  readonly profile: ProfileSummary;
  readonly failure: SignInRefusal | undefined;
  readonly onSubmit: (password: string) => void;
  readonly onBack: () => void;
}): ReactNode {
  return (
    <PasswordForm title="Save the guest session" submitLabel="Continue" {...props}>
      <button type="button" onClick={props.onBack}>
        Back
      </button>
    </PasswordForm>
  );
}

/** The screen over a locked session: only the password (or signing out) leads back. */
export function LockScreen(props: {
  readonly profile: ProfileSummary;
  readonly failure: SignInRefusal | undefined;
  readonly onSubmit: (password: string) => void;
  readonly onSignOut: () => void;
}): ReactNode {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Locked"
      style={{ position: 'fixed', inset: 0, background: 'var(--color-bg)' }}
    >
      <PasswordForm title="Locked" submitLabel="Unlock" {...props}>
        <button type="button" onClick={props.onSignOut}>
          Sign out
        </button>
      </PasswordForm>
    </div>
  );
}

const RESET_MESSAGES: Readonly<Record<'unknown-profile' | 'wrong-recovery-key', string>> = {
  'unknown-profile': 'This profile no longer exists.',
  'wrong-recovery-key': 'That recovery key does not fit this profile.',
};

/** Setting a new password with the recovery key shown when the profile was created. */
export function RecoveryResetScreen(props: {
  readonly profile: ProfileSummary;
  readonly failure: Exclude<ResetOutcome, { ok: true }> | undefined;
  readonly onSubmit: (recoveryKey: string, newPassword: string) => void;
  readonly onBack: () => void;
}): ReactNode {
  const [recoveryKey, setRecoveryKey] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const failure = props.failure;
  const keyError =
    failure === undefined || failure.reason === 'weak-password' ? undefined : RESET_MESSAGES[failure.reason];
  const passwordError = failure?.reason === 'weak-password' ? failure.problem : undefined;
  const mismatch = confirmation !== '' && confirmation !== password ? 'Passwords do not match.' : undefined;
  return (
    <main aria-labelledby="reset-title" style={{ maxWidth: 480, margin: '8vh auto' }}>
      <h1 id="reset-title">Use recovery key</h1>
      <p>{props.profile.name}</p>
      <form
        style={{ display: 'grid', gap: 'var(--space-3)' }}
        onSubmit={(event) => {
          event.preventDefault();
          props.onSubmit(recoveryKey, password);
        }}
      >
        <Field id="recovery-key" label="Recovery key" value={recoveryKey} error={keyError} onChange={setRecoveryKey} />
        <Field
          id="new-password"
          label="New password"
          type="password"
          value={password}
          error={passwordError}
          onChange={setPassword}
        />
        <Field
          id="new-password-confirmation"
          label="Confirm new password"
          type="password"
          value={confirmation}
          error={mismatch}
          onChange={setConfirmation}
        />
        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
          <button type="submit" disabled={recoveryKey === '' || password === '' || password !== confirmation}>
            Reset password
          </button>
          <button type="button" onClick={props.onBack}>
            Back
          </button>
        </div>
      </form>
    </main>
  );
}
