import { Dialog } from '@api-client/ui';
import type { ReactNode } from 'react';

export function StartScreen({ onContinue }: { readonly onContinue: () => void }): ReactNode {
  return (
    <main
      aria-labelledby="start-title"
      style={{ maxWidth: 560, margin: '10vh auto', display: 'grid', gap: 'var(--space-3)' }}
    >
      <h1 id="start-title">API Client</h1>
      <p>Guest work is deleted when the session ends.</p>
      <button type="button" onClick={onContinue}>
        Continue as guest
      </button>
      <button type="button" disabled title="Available with profiles">
        Sign in
      </button>
      <button type="button" disabled title="Available with profiles">
        Create profile
      </button>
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
}: {
  readonly onCancel: () => void;
  readonly onDiscard: () => void;
}): ReactNode {
  return (
    <Dialog title="Close the guest session?" onEscape={onCancel}>
      <p>Your guest work is deleted when you close. Save it first by signing in or creating a profile, or export it.</p>
      <button type="button" disabled title="Available with profiles">
        Sign in
      </button>
      <button type="button" disabled title="Available with profiles">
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
