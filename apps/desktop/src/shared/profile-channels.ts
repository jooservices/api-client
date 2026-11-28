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

export const profileChannels = [profilesListChannel, profilesCheckChannel, profilesCreateChannel] as const;
