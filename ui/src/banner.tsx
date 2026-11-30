import type { ReactNode } from 'react';
import { useI18n } from './i18n.js';

export interface GuestBannerProps {
  readonly onSignIn: () => void;
  readonly onCreateProfile: () => void;
  readonly onCollapse: () => void;
}

/** The banner of a guest session; collapsing it hides it until the next start. */
export function GuestBanner({ onSignIn, onCreateProfile, onCollapse }: GuestBannerProps): ReactNode {
  const { t } = useI18n();
  return (
    <section
      aria-label={t('guest.banner.label')}
      style={{
        display: 'flex',
        gap: 'var(--space-3)',
        alignItems: 'center',
        padding: 'var(--space-2) var(--space-4)',
        background: 'var(--color-surface)',
      }}
    >
      <span>{t('guest.banner.message')}</span>
      <button type="button" onClick={onSignIn}>
        {t('action.signIn')}
      </button>
      <button type="button" onClick={onCreateProfile}>
        {t('action.createProfile')}
      </button>
      <button type="button" aria-label={t('guest.banner.hide')} onClick={onCollapse}>
        ×
      </button>
    </section>
  );
}
