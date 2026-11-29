import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const profileSchema = z.object({
  id: z.string(),
  name: z.string(),
  isTemporary: z.boolean(),
  createdAt: z.string(),
  username: z.string().optional(),
  avatar: z.string().optional(),
  isDefault: z.boolean().optional(),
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

/** What signing in or unlocking answers: the session, or why the password was refused. */
const signInResult = z.union([
  signedIn,
  z.object({ ok: z.literal(false), reason: z.literal('unknown-profile') }),
  z.object({ ok: z.literal(false), reason: z.literal('delayed'), retryAfterSeconds: z.number() }),
  z.object({
    ok: z.literal(false),
    reason: z.literal('wrong-password'),
    failures: z.number(),
    retryAfterSeconds: z.number(),
  }),
]);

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
] as const;
