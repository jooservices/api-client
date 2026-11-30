import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { SessionSnapshot } from '../start/api.js';
import { Field } from './field.js';
import type { ManageApi } from './manage-api.js';

type SnapshotProfile = NonNullable<SessionSnapshot['profile']>;

export interface ProfileFieldsSectionProps {
  readonly profile: SnapshotProfile;
  readonly api: ManageApi;
  readonly onSnapshot: (snapshot: SessionSnapshot) => void;
}

/** A picked image as a data URL, the form in which the avatar is stored. */
async function readImage(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${file.type};base64,${btoa(binary)}`;
}

/** The display name, the unique username, the avatar and the "about me" text. */
export function ProfileFieldsSection({ profile, api, onSnapshot }: ProfileFieldsSectionProps): ReactNode {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(profile.name);
  const [username, setUsername] = useState(profile.username ?? '');
  const [about, setAbout] = useState(profile.about ?? '');
  const [avatar, setAvatar] = useState(profile.avatar);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [saved, setSaved] = useState(false);
  return (
    <section aria-label={t('profiles.detailsLabel')} style={{ display: 'grid', gap: 'var(--space-2)' }}>
      <h3>{t('profiles.profileSection')}</h3>
      <form
        style={{ display: 'grid', gap: 'var(--space-2)' }}
        onSubmit={(event) => {
          event.preventDefault();
          void api.update({ displayName, username, avatar, about }).then((outcome) => {
            setSaved(outcome.ok);
            setErrors(outcome.ok ? {} : outcome.errors);
            if (outcome.ok) onSnapshot(outcome.snapshot);
          });
        }}
      >
        <Field
          id="settings-name"
          label={t('profiles.displayName')}
          value={displayName}
          error={errors['displayName']}
          onChange={setDisplayName}
        />
        <Field
          id="settings-username"
          label={t('profiles.username')}
          value={username}
          error={errors['username']}
          onChange={setUsername}
        />
        <label htmlFor="settings-about">{t('profiles.aboutMe')}</label>
        <textarea
          id="settings-about"
          value={about}
          aria-invalid={errors['about'] !== undefined}
          onChange={(event) => {
            setAbout(event.target.value);
          }}
        />
        {errors['about'] === undefined ? null : <span role="alert">{errors['about']}</span>}
        {avatar === undefined ? null : <img src={avatar} alt={t('profiles.avatarPreview')} width={48} height={48} />}
        <label htmlFor="settings-avatar">{t('profiles.avatar')}</label>
        <input
          id="settings-avatar"
          type="file"
          accept="image/*"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file !== undefined) void readImage(file).then(setAvatar);
          }}
        />
        {errors['avatar'] === undefined ? null : <span role="alert">{errors['avatar']}</span>}
        <button type="submit">{t('profiles.saveProfile')}</button>
        {saved ? <span role="status">{t('profiles.profileSaved')}</span> : null}
      </form>
    </section>
  );
}
