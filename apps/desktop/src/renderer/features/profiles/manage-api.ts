import { createClient, type Invoke } from '@api-client/ipc';
import {
  profileChangePasswordChannel,
  profileDeleteChannel,
  profileEndSessionChannel,
  profileExportChannel,
  profileRecoveryKeyChannel,
  profileSessionsChannel,
  profileUpdateChannel,
  profilesImportChannel,
} from '../../../shared/manage-profile-channels.js';
import type { SessionSnapshot } from '../start/api.js';
import type { ProfileSummary } from './api.js';

/** Why a password was not accepted: a wrong one is counted and, after five, delayed. */
export type Refusal =
  | { readonly ok: false; readonly reason: 'unknown-profile' }
  | { readonly ok: false; readonly reason: 'delayed'; readonly retryAfterSeconds: number }
  | {
      readonly ok: false;
      readonly reason: 'wrong-password';
      readonly failures: number;
      readonly retryAfterSeconds: number;
    };

interface ProfileEdit {
  readonly displayName: string;
  readonly username: string;
  readonly avatar?: string | undefined;
  readonly about?: string | undefined;
}

export interface ActiveSession {
  readonly id: string;
  readonly kind: 'window' | 'cli';
  readonly label: string;
  readonly startedAt: string;
  readonly current: boolean;
}

export type ImportFailure = 'invalid-archive' | 'wrong-password' | 'username-taken' | 'already-exists';

export interface ManageApi {
  readonly update: (
    edit: ProfileEdit,
  ) => Promise<
    | { readonly ok: true; readonly snapshot: SessionSnapshot }
    | { readonly ok: false; readonly errors: Readonly<Record<string, string>> }
  >;
  readonly changePassword: (
    current: string,
    next: string,
  ) => Promise<
    { readonly ok: true } | { readonly ok: false; readonly reason: 'weak-password'; readonly problem: string } | Refusal
  >;
  readonly regenerateRecoveryKey: (
    password: string,
  ) => Promise<{ readonly ok: true; readonly recoveryKey: string } | Refusal>;
  readonly remove: (
    username: string,
    password: string,
  ) => Promise<
    | { readonly ok: true; readonly snapshot: SessionSnapshot }
    | { readonly ok: false; readonly reason: 'username-mismatch' }
    | Refusal
  >;
  readonly exportProfile: (
    password: string,
  ) => Promise<
    { readonly ok: true; readonly path: string } | { readonly ok: false; readonly reason: 'cancelled' } | Refusal
  >;
  readonly importProfile: (
    archive: string,
    password: string,
  ) => Promise<
    { readonly ok: true; readonly profile: ProfileSummary } | { readonly ok: false; readonly reason: ImportFailure }
  >;
  readonly sessions: () => Promise<readonly ActiveSession[]>;
  readonly endSession: (
    id: string,
  ) => Promise<{ readonly ok: true; readonly snapshot: SessionSnapshot } | { readonly ok: false }>;
}

/** The profile management calls of the main process as plain functions. */
export function createManageApi(invoke: Invoke): ManageApi {
  const call = createClient(invoke);
  return {
    update: (edit) => call(profileUpdateChannel, edit),
    changePassword: (current, next) => call(profileChangePasswordChannel, { current, next }),
    regenerateRecoveryKey: (password) => call(profileRecoveryKeyChannel, { password }),
    remove: (username, password) => call(profileDeleteChannel, { username, password }),
    exportProfile: (password) => call(profileExportChannel, { password }),
    importProfile: (archive, password) => call(profilesImportChannel, { archive, password }),
    sessions: async () => (await call(profileSessionsChannel, {})).sessions,
    endSession: (id) => call(profileEndSessionChannel, { id }),
  };
}
