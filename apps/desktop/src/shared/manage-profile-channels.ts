import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { profileSchema, refusal, sessionSchema } from './profile-channels.js';

const errors = z.record(z.string(), z.string());
const snapshotOk = z.object({ ok: z.literal(true), snapshot: sessionSchema });

/** Edits the display name, username, avatar and about text of the signed in profile. */
export const profileUpdateChannel = defineChannel(
  'profile.update',
  z.object({
    displayName: z.string(),
    username: z.string(),
    avatar: z.string().optional(),
    about: z.string().optional(),
  }),
  z.union([snapshotOk, z.object({ ok: z.literal(false), errors })]),
);

export const profileChangePasswordChannel = defineChannel(
  'profile.changePassword',
  z.object({ current: z.string(), next: z.string() }),
  z.union([
    z.object({ ok: z.literal(true) }),
    z.object({ ok: z.literal(false), reason: z.literal('weak-password'), problem: z.string() }),
    refusal,
  ]),
);

export const profileRecoveryKeyChannel = defineChannel(
  'profile.regenerateRecoveryKey',
  z.object({ password: z.string() }),
  z.union([z.object({ ok: z.literal(true), recoveryKey: z.string() }), refusal]),
);

export const profileDeleteChannel = defineChannel(
  'profile.delete',
  z.object({ username: z.string(), password: z.string() }),
  z.union([snapshotOk, z.object({ ok: z.literal(false), reason: z.literal('username-mismatch') }), refusal]),
);

/** Writes the encrypted archive of the profile to a file the user chooses. */
export const profileExportChannel = defineChannel(
  'profile.export',
  z.object({ password: z.string() }),
  z.union([
    z.object({ ok: z.literal(true), path: z.string() }),
    z.object({ ok: z.literal(false), reason: z.literal('cancelled') }),
    refusal,
  ]),
);

/** Recreates a profile from the text of an archive file and the password of that profile. */
export const profilesImportChannel = defineChannel(
  'profiles.import',
  z.object({ archive: z.string(), password: z.string() }),
  z.union([
    z.object({ ok: z.literal(true), profile: profileSchema }),
    z.object({
      ok: z.literal(false),
      reason: z.enum(['invalid-archive', 'wrong-password', 'username-taken', 'already-exists']),
    }),
  ]),
);

const activeSession = z.object({
  id: z.string(),
  kind: z.enum(['window', 'cli']),
  label: z.string(),
  startedAt: z.string(),
  /** True for the window that asks. */
  current: z.boolean(),
});

export const profileSessionsChannel = defineChannel(
  'profile.sessions',
  z.object({}),
  z.object({ sessions: z.array(activeSession) }),
);

/** Ends a session; ending the session of this window signs the profile out. */
export const profileEndSessionChannel = defineChannel(
  'profile.endSession',
  z.object({ id: z.string() }),
  z.union([snapshotOk, z.object({ ok: z.literal(false) })]),
);

export const manageProfileChannels = [
  profileUpdateChannel,
  profileChangePasswordChannel,
  profileRecoveryKeyChannel,
  profileDeleteChannel,
  profileExportChannel,
  profilesImportChannel,
  profileSessionsChannel,
  profileEndSessionChannel,
] as const;
