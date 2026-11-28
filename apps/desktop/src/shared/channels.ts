import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';

const versions = z.object({
  app: z.string(),
  electron: z.string(),
  node: z.string(),
  chromium: z.string(),
  sqlite: z.string(),
});

const profile = z.object({ id: z.string(), name: z.string(), isTemporary: z.boolean(), createdAt: z.string() });

const session = z.object({
  state: z.enum(['start', 'guest', 'signedIn', 'locked', 'ending']),
  profile: profile.optional(),
  abandoned: z.number(),
});

const nothing = z.object({});

export const versionsChannel = defineChannel('app.versions', nothing, versions);
export const sessionChannel = defineChannel('session.get', nothing, session);
export const startGuestChannel = defineChannel('session.startGuest', nothing, session);
export const recoverChannel = defineChannel('session.recover', nothing, session);
export const declineRecoveryChannel = defineChannel('session.declineRecovery', nothing, session);
export const discardAndQuitChannel = defineChannel('session.discardAndQuit', nothing, session);

export const channels = [
  versionsChannel,
  sessionChannel,
  startGuestChannel,
  recoverChannel,
  declineRecoveryChannel,
  discardAndQuitChannel,
] as const;

/** Sent by the main process when the user tries to close a window that has a guest session. */
export const CLOSE_REQUESTED_EVENT = 'app.closeRequested';
