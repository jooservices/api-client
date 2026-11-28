import type { ReactNode } from 'react';

export interface GuestBannerProps {
  readonly onSignIn: () => void;
  readonly onCreateProfile: () => void;
  readonly onCollapse: () => void;
}

/** The banner of a guest session; collapsing it hides it until the next start. */
export function GuestBanner({ onSignIn, onCreateProfile, onCollapse }: GuestBannerProps): ReactNode {
  return (
    <section
      aria-label="Guest session"
      style={{
        display: 'flex',
        gap: 'var(--space-3)',
        alignItems: 'center',
        padding: 'var(--space-2) var(--space-4)',
        background: 'var(--color-surface)',
      }}
    >
      <span>You are using API Client as a guest. Your work is deleted when this session ends.</span>
      <button type="button" onClick={onSignIn}>
        Sign in
      </button>
      <button type="button" onClick={onCreateProfile}>
        Create profile
      </button>
      <button type="button" aria-label="Hide the guest banner" onClick={onCollapse}>
        ×
      </button>
    </section>
  );
}
