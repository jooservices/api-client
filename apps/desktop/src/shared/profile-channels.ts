import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

export const profileSchema = z.object({
  id: z.string(),
  name: z.string(),
  isTemporary: z.boolean(),
  createdAt: z.string(),
  username: z.string().optional(),
  avatar: z.string().optional(),
  isDefault: z.boolean().optional(),
  about: z.string().optional(),
});

export const sessionSchema = z.object({
  state: z.enum(['start', 'guest', 'signedIn', 'locked', 'ending']),
  profile: profileSchema.optional(),
  abandoned: z.number(),
  staySignedIn: z.boolean().optional(),
  autoLockMinutes: z.number().optional(),
  layout: z.string().optional(),
});

const form = z.object({
  displayName: z.string(),
  username: z.string(),
  password: z.string(),
  avatar: z.string().optional(),
});

const errors = z.record(z.string(), z.string());

export const profilesListChannel = defineChannel(
  'profiles.list',
  z.object({}),
  z.object({ profiles: z.array(profileSchema) }),
);

export const profilesCheckChannel = defineChannel('profiles.check', form, z.object({ errors, strength: z.number() }));

export const profilesCreateChannel = defineChannel(
  'profiles.create',
  form.extend({ staySignedIn: z.boolean() }),
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), snapshot: sessionSchema, recoveryKey: z.string() }),
    z.object({ ok: z.literal(false), errors }),
  ]),
);

const signedIn = z.object({ ok: z.literal(true), snapshot: sessionSchema });

/** Why a password was refused. */
export const refusal = z.union([
  z.object({ ok: z.literal(false), reason: z.literal('unknown-profile') }),
  z.object({ ok: z.literal(false), reason: z.literal('delayed'), retryAfterSeconds: z.number() }),
  z.object({
    ok: z.literal(false),
    reason: z.literal('wrong-password'),
    failures: z.number(),
    retryAfterSeconds: z.number(),
  }),
]);

/** What signing in or unlocking answers: the session, or why the password was refused. */
const signInResult = z.union([signedIn, refusal]);

export const profilesSignInChannel = defineChannel(
  'profiles.signIn',
  z.object({ profileId: z.string(), password: z.string() }),
  signInResult,
);

export const profilesResetPasswordChannel = defineChannel(
  'profiles.resetPassword',
  z.object({ profileId: z.string(), recoveryKey: z.string(), newPassword: z.string() }),
  z.union([
    signedIn,
    z.object({ ok: z.literal(false), reason: z.enum(['unknown-profile', 'wrong-recovery-key']) }),
    z.object({ ok: z.literal(false), reason: z.literal('weak-password'), problem: z.string() }),
  ]),
);

export const sessionLockChannel = defineChannel('session.lock', z.object({}), sessionSchema);

export const sessionUnlockChannel = defineChannel('session.unlock', z.object({ password: z.string() }), signInResult);

export const sessionSignOutChannel = defineChannel('session.signOut', z.object({}), sessionSchema);

export const sessionStayChannel = defineChannel(
  'session.staySignedIn',
  z.object({ enabled: z.boolean() }),
  z.union([signedIn, z.object({ ok: z.literal(false), reason: z.literal('keychain-unavailable') })]),
);

export const sessionAutoLockChannel = defineChannel(
  'session.autoLock',
  z.object({ minutes: z.number().nullable() }),
  sessionSchema,
);

export const sessionSaveLayoutChannel = defineChannel(
  'session.saveLayout',
  z.object({ layout: z.string() }),
  z.object({}),
);

const resolution = z.enum(['keep-both', 'replace', 'skip']);

const target = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('own') }),
  z.object({ kind: z.literal('existing'), workspaceId: z.string() }),
  z.object({ kind: z.literal('new'), name: z.string() }),
]);

const moveFailed = z.object({ ok: z.literal(false), moveFailed: z.string() });

/** A guest creates a profile and the session is saved into it in one step. */
export const sessionSaveIntoNewChannel = defineChannel(
  'session.saveIntoNewProfile',
  form.extend({ staySignedIn: z.boolean() }),
  z.union([
    z.object({ ok: z.literal(true), snapshot: sessionSchema, recoveryKey: z.string() }),
    z.object({ ok: z.literal(false), errors }),
    moveFailed,
  ]),
);

/** A guest proves the password of an existing profile; the answer is what would be saved and where to. */
export const sessionPrepareSaveChannel = defineChannel(
  'session.prepareSave',
  z.object({ profileId: z.string(), password: z.string() }),
  z.union([
    z.object({
      ok: z.literal(true),
      overview: z.object({
        summary: z.object({
          workspaces: z.number(),
          collections: z.number(),
          folders: z.number(),
          requests: z.number(),
          documents: z.number(),
          elements: z.number(),
          headerPresets: z.number(),
        }),
        workspaces: z.array(z.object({ id: z.string(), name: z.string() })),
        newWorkspaceName: z.string(),
      }),
    }),
    refusal,
  ]),
);

export const sessionSaveConflictsChannel = defineChannel(
  'session.saveConflicts',
  z.object({ target }),
  z.object({
    conflicts: z.array(
      z.object({
        id: z.string(),
        kind: z.enum(['workspace', 'collection', 'folder', 'request', 'document', 'element', 'header preset']),
        name: z.string(),
      }),
    ),
  }),
);

export const sessionSaveIntoProfileChannel = defineChannel(
  'session.saveIntoProfile',
  z.object({ target, resolutions: z.record(z.string(), resolution), fallback: resolution }),
  z.union([signedIn, moveFailed]),
);

export const sessionCancelSaveChannel = defineChannel('session.cancelSave', z.object({}), z.object({}));

/** How many items the guest session holds, for the chip in the header. */
export const sessionUnsavedItemsChannel = defineChannel(
  'session.unsavedItems',
  z.object({}),
  z.object({ count: z.number() }),
);

export const profileChannels = [
  profilesListChannel,
  profilesCheckChannel,
  profilesCreateChannel,
  profilesSignInChannel,
  profilesResetPasswordChannel,
  sessionLockChannel,
  sessionUnlockChannel,
  sessionSignOutChannel,
  sessionStayChannel,
  sessionAutoLockChannel,
  sessionSaveLayoutChannel,
  sessionSaveIntoNewChannel,
  sessionPrepareSaveChannel,
  sessionSaveConflictsChannel,
  sessionSaveIntoProfileChannel,
  sessionCancelSaveChannel,
  sessionUnsavedItemsChannel,
] as const;
