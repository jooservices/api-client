import { createClient, type Invoke } from '@api-client/ipc';
import {
  declineRecoveryChannel,
  discardAndQuitChannel,
  recoverChannel,
  sessionChannel,
  startGuestChannel,
} from '../../../shared/channels.js';
import {
  profilesResetPasswordChannel,
  profilesSignInChannel,
  sessionAutoLockChannel,
  sessionLockChannel,
  sessionSaveLayoutChannel,
  sessionSignOutChannel,
  sessionStayChannel,
  sessionUnlockChannel,
} from '../../../shared/profile-channels.js';

export interface SessionSnapshot {
  readonly state: 'start' | 'guest' | 'signedIn' | 'locked' | 'ending';
  readonly profile?:
    | { readonly id: string; readonly name: string; readonly isTemporary: boolean; readonly createdAt: string }
    | undefined;
  readonly abandoned: number;
  readonly staySignedIn?: boolean | undefined;
  readonly autoLockMinutes?: number | undefined;
  readonly layout?: string | undefined;
}

/** What a refused sign-in or unlock tells the user. */
export type SignInRefusal =
  | { readonly ok: false; readonly reason: 'unknown-profile' }
  | { readonly ok: false; readonly reason: 'delayed'; readonly retryAfterSeconds: number }
  | {
      readonly ok: false;
      readonly reason: 'wrong-password';
      readonly failures: number;
      readonly retryAfterSeconds: number;
    };

export type SignInOutcome = { readonly ok: true; readonly snapshot: SessionSnapshot } | SignInRefusal;

export type ResetOutcome =
  | { readonly ok: true; readonly snapshot: SessionSnapshot }
  | { readonly ok: false; readonly reason: 'unknown-profile' | 'wrong-recovery-key' }
  | { readonly ok: false; readonly reason: 'weak-password'; readonly problem: string };

type StayOutcome =
  | { readonly ok: true; readonly snapshot: SessionSnapshot }
  | { readonly ok: false; readonly reason: 'keychain-unavailable' };

export interface SessionApi {
  get(): Promise<SessionSnapshot>;
  startGuest(): Promise<SessionSnapshot>;
  recover(): Promise<SessionSnapshot>;
  declineRecovery(): Promise<SessionSnapshot>;
  discardAndQuit(): Promise<SessionSnapshot>;
  signIn(profileId: string, password: string): Promise<SignInOutcome>;
  resetPassword(profileId: string, recoveryKey: string, newPassword: string): Promise<ResetOutcome>;
  lock(): Promise<SessionSnapshot>;
  unlock(password: string): Promise<SignInOutcome>;
  signOut(): Promise<SessionSnapshot>;
  setStaySignedIn(enabled: boolean): Promise<StayOutcome>;
  setAutoLock(minutes: number | undefined): Promise<SessionSnapshot>;
  saveLayout(layout: string): Promise<void>;
}

/** The session calls of the main process as plain functions. */
export function createSessionApi(invoke: Invoke): SessionApi {
  const call = createClient(invoke);
  return {
    get: () => call(sessionChannel, {}),
    startGuest: () => call(startGuestChannel, {}),
    recover: () => call(recoverChannel, {}),
    declineRecovery: () => call(declineRecoveryChannel, {}),
    discardAndQuit: () => call(discardAndQuitChannel, {}),
    signIn: (profileId, password) => call(profilesSignInChannel, { profileId, password }),
    resetPassword: (profileId, recoveryKey, newPassword) =>
      call(profilesResetPasswordChannel, { profileId, recoveryKey, newPassword }),
    lock: () => call(sessionLockChannel, {}),
    unlock: (password) => call(sessionUnlockChannel, { password }),
    signOut: () => call(sessionSignOutChannel, {}),
    setStaySignedIn: (enabled) => call(sessionStayChannel, { enabled }),
    setAutoLock: (minutes) => call(sessionAutoLockChannel, { minutes: minutes ?? null }),
    saveLayout: async (layout) => {
      await call(sessionSaveLayoutChannel, { layout });
    },
  };
}
