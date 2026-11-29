import { createClient, type Invoke } from '@api-client/ipc';
import { profilesCheckChannel, profilesCreateChannel, profilesListChannel } from '../../../shared/profile-channels.js';
import type { SessionSnapshot } from '../start/api.js';

export interface ProfileSummary {
  readonly id: string;
  readonly name: string;
  readonly username?: string | undefined;
  readonly avatar?: string | undefined;
  readonly isDefault?: boolean | undefined;
  readonly about?: string | undefined;
}

export interface ProfileForm {
  readonly displayName: string;
  readonly username: string;
  readonly password: string;
  readonly avatar?: string | undefined;
}

export interface FormCheck {
  readonly errors: Readonly<Record<string, string>>;
  readonly strength: number;
}

export interface CreateInput extends ProfileForm {
  readonly staySignedIn: boolean;
}

export type CreateResult =
  | { readonly ok: true; readonly snapshot: SessionSnapshot; readonly recoveryKey: string }
  | { readonly ok: false; readonly errors: Readonly<Record<string, string>> };

export interface ProfilesApi {
  readonly list: () => Promise<readonly ProfileSummary[]>;
  readonly check: (form: ProfileForm) => Promise<FormCheck>;
  readonly create: (input: CreateInput) => Promise<CreateResult>;
}

/** The profile calls of the main process as plain functions. */
export function createProfilesApi(invoke: Invoke): ProfilesApi {
  const call = createClient(invoke);
  return {
    list: async () => (await call(profilesListChannel, {})).profiles,
    check: (form) => call(profilesCheckChannel, form),
    create: (input) => call(profilesCreateChannel, input),
  };
}
