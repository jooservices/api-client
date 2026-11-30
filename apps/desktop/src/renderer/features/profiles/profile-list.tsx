import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { ProfileSummary } from './api.js';

export interface ProfileListProps {
  readonly profiles: readonly ProfileSummary[];
  readonly selected: string | undefined;
  readonly onSelect: (id: string) => void;
}

function Avatar({ profile }: { readonly profile: ProfileSummary }): ReactNode {
  const size = { width: 32, height: 32, borderRadius: '50%' } as const;
  if (profile.avatar !== undefined) return <img src={profile.avatar} alt="" style={{ ...size, objectFit: 'cover' }} />;
  return (
    <span
      aria-hidden="true"
      style={{
        ...size,
        display: 'inline-grid',
        placeItems: 'center',
        background: 'var(--color-accent)',
        color: 'var(--color-on-accent)',
      }}
    >
      {profile.name.charAt(0).toUpperCase()}
    </span>
  );
}

/** The local profiles with avatar and display name; one radio is selected. */
export function ProfileList({ profiles, selected, onSelect }: ProfileListProps): ReactNode {
  const { t } = useI18n();
  if (profiles.length === 0) return null;
  return (
    <div role="radiogroup" aria-label={t('profiles.listLabel')} style={{ display: 'grid', gap: 'var(--space-2)' }}>
      {profiles.map((profile) => (
        <label key={profile.id} style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
          <input
            type="radio"
            name="profile"
            checked={profile.id === selected}
            onChange={() => {
              onSelect(profile.id);
            }}
          />
          <Avatar profile={profile} />
          <span>{profile.name}</span>
        </label>
      ))}
    </div>
  );
}
