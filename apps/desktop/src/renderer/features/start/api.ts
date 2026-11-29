import { createClient, type Invoke } from '@api-client/ipc';
import {
  declineRecoveryChannel,
  discardAndQuitChannel,
  recoverChannel,
  sessionChannel,
  startGuestChannel,
} from '../../../shared/channels.js';
import type { CreateInput } from '../profiles/api.js';
import {
  profilesResetPasswordChannel,
  profilesSignInChannel,
  sessionAutoLockChannel,
  sessionCancelSaveChannel,
  sessionLockChannel,
  sessionPrepareSaveChannel,
  sessionSaveConflictsChannel,
  sessionSaveIntoNewChannel,
  sessionSaveIntoProfileChannel,
  sessionSaveLayoutChannel,
  sessionSignOutChannel,
  sessionStayChannel,
  sessionUnlockChannel,
  sessionUnsavedItemsChannel,
} from '../../../shared/profile-channels.js';

export interface SessionSnapshot {
  readonly state: 'start' | 'guest' | 'signedIn' | 'locked' | 'ending';
  readonly profile?:
    | {
        readonly id: string;
        readonly name: string;
        readonly isTemporary: boolean;
        readonly createdAt: string;
        readonly username?: string | undefined;
        readonly avatar?: string | undefined;
        readonly about?: string | undefined;
        readonly isDefault?: boolean | undefined;
      }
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

export interface SaveOverview {
  readonly summary: {
    readonly workspaces: number;
    readonly collections: number;
    readonly folders: number;
    readonly requests: number;
    readonly documents: number;
    readonly elements: number;
    readonly headerPresets: number;
  };
  readonly workspaces: readonly { readonly id: string; readonly name: string }[];
  readonly newWorkspaceName: string;
}

export type SavePreparation = { readonly ok: true; readonly overview: SaveOverview } | SignInRefusal;

export type MoveTarget =
  | { readonly kind: 'own' }
  | { readonly kind: 'existing'; readonly workspaceId: string }
  | { readonly kind: 'new'; readonly name: string };

export type Resolution = 'keep-both' | 'replace' | 'skip';

export interface SaveChoices {
  readonly target: MoveTarget;
  readonly resolutions: Readonly<Record<string, Resolution>>;
  readonly fallback: Resolution;
}

export interface SessionConflict {
  readonly id: string;
  readonly kind: string;
  readonly name: string;
}

export type SaveOutcome =
  { readonly ok: true; readonly snapshot: SessionSnapshot } | { readonly ok: false; readonly moveFailed: string };

export type NewProfileSaveOutcome =
  | { readonly ok: true; readonly snapshot: SessionSnapshot; readonly recoveryKey: string }
  | { readonly ok: false; readonly errors: Readonly<Record<string, string>> }
  | { readonly ok: false; readonly moveFailed: string };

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
  saveIntoNewProfile(input: CreateInput): Promise<NewProfileSaveOutcome>;
  prepareSave(profileId: string, password: string): Promise<SavePreparation>;
  saveConflicts(target: MoveTarget): Promise<readonly SessionConflict[]>;
  saveIntoProfile(choices: SaveChoices): Promise<SaveOutcome>;
  cancelSave(): Promise<void>;
  /** How many items the guest session holds. */
  unsavedItems(): Promise<number>;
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
    saveIntoNewProfile: (input) => call(sessionSaveIntoNewChannel, input),
    prepareSave: (profileId, password) => call(sessionPrepareSaveChannel, { profileId, password }),
    saveConflicts: async (target) => (await call(sessionSaveConflictsChannel, { target })).conflicts,
    saveIntoProfile: (choices) => call(sessionSaveIntoProfileChannel, choices),
    cancelSave: async () => {
      await call(sessionCancelSaveChannel, {});
    },
    unsavedItems: async () => (await call(sessionUnsavedItemsChannel, {})).count,
  };
}
