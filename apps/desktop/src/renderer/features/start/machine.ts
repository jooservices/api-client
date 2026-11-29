import { assign, fromPromise, setup, type DoneActorEvent } from 'xstate';
import type { CreateInput, CreateResult, ProfileSummary, ProfilesApi } from '../profiles/api.js';
import type {
  NewProfileSaveOutcome,
  ResetOutcome,
  SaveChoices,
  SaveOutcome,
  SaveOverview,
  SavePreparation,
  SessionApi,
  SessionSnapshot,
  SignInOutcome,
  SignInRefusal,
} from './api.js';

interface SessionContext {
  readonly snapshot: SessionSnapshot;
  readonly profiles: readonly ProfileSummary[];
  readonly bannerCollapsed: boolean;
  readonly errors: Readonly<Record<string, string>>;
  readonly recoveryKey: string;
  /** The profile whose password is being asked for. */
  readonly signingIn: string;
  readonly signInFailure: SignInRefusal | undefined;
  readonly resetFailure: Exclude<ResetOutcome, { ok: true }> | undefined;
  /** What a guest would save into the profile whose password was typed. */
  readonly overview: SaveOverview;
  /** Why saving the guest session failed; empty when it did not. */
  readonly saveFailure: string;
}

export type SessionMachineEvent =
  | { type: 'CONTINUE_AS_GUEST' }
  | { type: 'CREATE_PROFILE' }
  | { type: 'SIGN_IN'; profileId: string }
  | { type: 'ATTEMPT'; password: string }
  | { type: 'USE_RECOVERY_KEY' }
  | { type: 'RESET'; recoveryKey: string; newPassword: string }
  | { type: 'BACK' }
  | { type: 'SUBMIT'; input: CreateInput }
  | { type: 'KEY_SAVED' }
  | { type: 'RECOVER' }
  | { type: 'DECLINE' }
  | { type: 'COLLAPSE_BANNER' }
  | { type: 'CLOSE_REQUESTED' }
  | { type: 'CANCEL' }
  | { type: 'DISCARD' }
  | { type: 'LOCK' }
  | { type: 'UNLOCK'; password: string }
  | { type: 'SIGN_OUT'; layout?: string }
  | { type: 'SAVE_CREATE' }
  | { type: 'SAVE_SIGN_IN' }
  | { type: 'SAVE'; choices: SaveChoices }
  | { type: 'SNAPSHOT'; snapshot: SessionSnapshot }
  | { type: 'RELOAD' };

/** The overview before a guest has proven the password of the profile to save into. */
const NO_OVERVIEW: SaveOverview = {
  summary: { workspaces: 0, collections: 0, folders: 0, requests: 0, documents: 0, elements: 0, headerPresets: 0 },
  workspaces: [],
  newWorkspaceName: '',
};

interface Loaded {
  readonly snapshot: SessionSnapshot;
  readonly profiles: readonly ProfileSummary[];
}

const snapshotOf = (event: unknown): SessionSnapshot => (event as DoneActorEvent<SessionSnapshot>).output;
const loadedOf = (event: unknown): Loaded => (event as DoneActorEvent<Loaded>).output;
const outcomeOf = (event: unknown): SignInOutcome => (event as DoneActorEvent<SignInOutcome>).output;
const resetOf = (event: unknown): ResetOutcome => (event as DoneActorEvent<ResetOutcome>).output;
const createdOf = (event: unknown): Extract<CreateResult, { ok: true }> =>
  resultOf(event) as Extract<CreateResult, { ok: true }>;
const refusedOf = (event: unknown): Extract<CreateResult, { ok: false }> =>
  resultOf(event) as Extract<CreateResult, { ok: false }>;
const resultOf = (event: unknown): CreateResult => (event as DoneActorEvent<CreateResult>).output;
type EventOf<T extends SessionMachineEvent['type']> = Extract<SessionMachineEvent, { type: T }>;
const signInChoice = (event: unknown): EventOf<'SIGN_IN'> => event as EventOf<'SIGN_IN'>;
const attemptOf = (event: unknown): EventOf<'ATTEMPT'> => event as EventOf<'ATTEMPT'>;
const resetEventOf = (event: unknown): EventOf<'RESET'> => event as EventOf<'RESET'>;
const unlockOf = (event: unknown): EventOf<'UNLOCK'> => event as EventOf<'UNLOCK'>;
const signOutOf = (event: unknown): EventOf<'SIGN_OUT'> => event as EventOf<'SIGN_OUT'>;
const snapshotEventOf = (event: unknown): EventOf<'SNAPSHOT'> => event as EventOf<'SNAPSHOT'>;
const preparedOf = (event: unknown): SavePreparation => (event as DoneActorEvent<SavePreparation>).output;
const savedOf = (event: unknown): SaveOutcome => (event as DoneActorEvent<SaveOutcome>).output;
const newSavedOf = (event: unknown): NewProfileSaveOutcome => (event as DoneActorEvent<NewProfileSaveOutcome>).output;
const choicesOf = (event: unknown): SaveChoices => (event as EventOf<'SAVE'>).choices;

/**
 * The start flow of a window: load the session and the profiles, offer the start screen, the profile creation, the
 * sign-in or the recovery of an abandoned guest session, show the workbench, lock and unlock it, and handle a close
 * request while a guest session is active.
 */
export function createSessionMachine(api: SessionApi, profiles: ProfilesApi) {
  return setup({
    types: { context: {} as SessionContext, events: {} as SessionMachineEvent },
    actors: {
      load: fromPromise(async (): Promise<Loaded> => ({ snapshot: await api.get(), profiles: await profiles.list() })),
      startGuest: fromPromise(() => api.startGuest()),
      recover: fromPromise(() => api.recover()),
      decline: fromPromise(() => api.declineRecovery()),
      discard: fromPromise(() => api.discardAndQuit()),
      createProfile: fromPromise(({ input }: { input: CreateInput }) => profiles.create(input)),
      signIn: fromPromise(({ input }: { input: { profileId: string; password: string } }) =>
        api.signIn(input.profileId, input.password),
      ),
      reset: fromPromise(({ input }: { input: { profileId: string; recoveryKey: string; newPassword: string } }) =>
        api.resetPassword(input.profileId, input.recoveryKey, input.newPassword),
      ),
      saveIntoNew: fromPromise(({ input }: { input: CreateInput }) => api.saveIntoNewProfile(input)),
      prepareSave: fromPromise(({ input }: { input: { profileId: string; password: string } }) =>
        api.prepareSave(input.profileId, input.password),
      ),
      saveIntoProfile: fromPromise(({ input }: { input: SaveChoices }) => api.saveIntoProfile(input)),
      cancelSave: fromPromise(() => api.cancelSave()),
      lock: fromPromise(() => api.lock()),
      unlock: fromPromise(({ input }: { input: { password: string } }) => api.unlock(input.password)),
      signOut: fromPromise(async ({ input }: { input: { layout: string | undefined } }) => {
        if (input.layout !== undefined) await api.saveLayout(input.layout);
        return api.signOut();
      }),
    },
    actions: {
      keep: assign({ snapshot: ({ event }) => snapshotOf(event) }),
      keepLoaded: assign({
        snapshot: ({ event }) => loadedOf(event).snapshot,
        profiles: ({ event }) => loadedOf(event).profiles,
      }),
      keepCreated: assign({
        snapshot: ({ event }) => createdOf(event).snapshot,
        recoveryKey: ({ event }) => createdOf(event).recoveryKey,
        errors: {},
      }),
      keepErrors: assign({ errors: ({ event }) => refusedOf(event).errors }),
      forgetKey: assign({ recoveryKey: '', errors: {} }),
      chooseProfile: assign({
        signingIn: ({ event }) => signInChoice(event).profileId,
        signInFailure: undefined,
        resetFailure: undefined,
      }),
      keepSignedIn: assign({
        snapshot: ({ event }) => (outcomeOf(event) as Extract<SignInOutcome, { ok: true }>).snapshot,
        signInFailure: undefined,
      }),
      keepSignInFailure: assign({ signInFailure: ({ event }) => outcomeOf(event) as SignInRefusal }),
      keepReset: assign({
        snapshot: ({ event }) => (resetOf(event) as Extract<ResetOutcome, { ok: true }>).snapshot,
        resetFailure: undefined,
      }),
      keepResetFailure: assign({ resetFailure: ({ event }) => resetOf(event) as Exclude<ResetOutcome, { ok: true }> }),
      keepSnapshot: assign({ snapshot: ({ event }) => snapshotEventOf(event).snapshot }),
      keepOverview: assign({
        overview: ({ event }) => (preparedOf(event) as Extract<SavePreparation, { ok: true }>).overview,
        signInFailure: undefined,
        saveFailure: '',
      }),
      keepNewSaved: assign({
        snapshot: ({ event }) =>
          (newSavedOf(event) as Extract<NewProfileSaveOutcome, { recoveryKey: string }>).snapshot,
        recoveryKey: ({ event }) =>
          (newSavedOf(event) as Extract<NewProfileSaveOutcome, { recoveryKey: string }>).recoveryKey,
        errors: {},
        saveFailure: '',
      }),
      keepNewSaveErrors: assign({
        errors: ({ event }) => (newSavedOf(event) as Extract<NewProfileSaveOutcome, { errors: object }>).errors,
        saveFailure: '',
      }),
      keepSaveFailure: assign({
        saveFailure: ({ event }) => (savedOf(event) as Extract<SaveOutcome, { ok: false }>).moveFailed,
      }),
      keepSaved: assign({
        snapshot: ({ event }) => (savedOf(event) as Extract<SaveOutcome, { ok: true }>).snapshot,
        overview: NO_OVERVIEW,
        saveFailure: '',
      }),
    },
    guards: {
      isOpen: ({ event }) => ['guest', 'signedIn'].includes(loadedOf(event).snapshot.state),
      hasAbandoned: ({ event }) => loadedOf(event).snapshot.abandoned > 0,
      created: ({ event }) => resultOf(event).ok,
      signedIn: ({ event }) => outcomeOf(event).ok,
      resetDone: ({ event }) => resetOf(event).ok,
      prepared: ({ event }) => preparedOf(event).ok,
      savedOk: ({ event }) => savedOf(event).ok,
      newSaved: ({ event }) => 'recoveryKey' in newSavedOf(event),
      newMoveFailed: ({ event }) => 'moveFailed' in newSavedOf(event),
    },
  }).createMachine({
    id: 'session',
    context: {
      snapshot: { state: 'start', abandoned: 0 },
      profiles: [],
      bannerCollapsed: false,
      errors: {},
      recoveryKey: '',
      signingIn: '',
      signInFailure: undefined,
      resetFailure: undefined,
      overview: NO_OVERVIEW,
      saveFailure: '',
    },
    initial: 'loading',
    states: {
      loading: {
        invoke: {
          src: 'load',
          onDone: [
            { guard: 'isOpen', target: 'workbench', actions: 'keepLoaded' },
            { guard: 'hasAbandoned', target: 'recovery', actions: 'keepLoaded' },
            { target: 'start', actions: 'keepLoaded' },
          ],
          onError: 'failed',
        },
      },
      start: {
        on: {
          CONTINUE_AS_GUEST: 'starting',
          CREATE_PROFILE: 'createProfile',
          SIGN_IN: { target: 'signIn', actions: 'chooseProfile' },
          RELOAD: 'loading',
        },
      },
      starting: { invoke: { src: 'startGuest', onDone: { target: 'workbench', actions: 'keep' }, onError: 'failed' } },
      signIn: {
        initial: 'editing',
        states: {
          editing: {
            on: { ATTEMPT: 'submitting', USE_RECOVERY_KEY: '#session.recoveryReset', BACK: '#session.start' },
          },
          submitting: {
            invoke: {
              src: 'signIn',
              input: ({ context, event }) => ({
                profileId: context.signingIn,
                password: attemptOf(event).password,
              }),
              onDone: [
                { guard: 'signedIn', target: '#session.workbench', actions: 'keepSignedIn' },
                { target: 'editing', actions: 'keepSignInFailure' },
              ],
              onError: '#session.failed',
            },
          },
        },
      },
      recoveryReset: {
        initial: 'editing',
        states: {
          editing: { on: { RESET: 'submitting', BACK: '#session.signIn' } },
          submitting: {
            invoke: {
              src: 'reset',
              input: ({ context, event }) => ({
                profileId: context.signingIn,
                recoveryKey: resetEventOf(event).recoveryKey,
                newPassword: resetEventOf(event).newPassword,
              }),
              onDone: [
                { guard: 'resetDone', target: '#session.workbench', actions: 'keepReset' },
                { target: 'editing', actions: 'keepResetFailure' },
              ],
              onError: '#session.failed',
            },
          },
        },
      },
      createProfile: {
        initial: 'editing',
        states: {
          editing: { on: { SUBMIT: 'submitting', BACK: '#session.start' } },
          submitting: {
            invoke: {
              src: 'createProfile',
              input: ({ event }) => (event as Extract<SessionMachineEvent, { type: 'SUBMIT' }>).input,
              onDone: [
                { guard: 'created', target: 'recoveryKey', actions: 'keepCreated' },
                { target: 'editing', actions: 'keepErrors' },
              ],
              onError: '#session.failed',
            },
          },
          recoveryKey: { on: { KEY_SAVED: { target: '#session.workbench', actions: 'forgetKey' } } },
        },
      },
      recovery: { on: { RECOVER: 'recovering', DECLINE: 'declining' } },
      recovering: { invoke: { src: 'recover', onDone: { target: 'workbench', actions: 'keep' }, onError: 'failed' } },
      declining: { invoke: { src: 'decline', onDone: { target: 'start', actions: 'keep' }, onError: 'failed' } },
      workbench: {
        initial: 'open',
        on: {
          COLLAPSE_BANNER: { actions: assign({ bannerCollapsed: true }) },
          SNAPSHOT: { actions: 'keepSnapshot' },
          RELOAD: '#session.loading',
        },
        states: {
          open: {
            on: {
              CLOSE_REQUESTED: 'closing',
              LOCK: 'locking',
              SIGN_OUT: '#session.signingOut',
              SAVE_CREATE: 'saveCreate',
              SAVE_SIGN_IN: 'saveSignIn',
            },
          },
          closing: {
            on: {
              CANCEL: 'open',
              DISCARD: '#session.discarding',
              SAVE_CREATE: 'saveCreate',
              SAVE_SIGN_IN: 'saveSignIn',
            },
          },
          saveCreate: {
            initial: 'editing',
            states: {
              editing: { on: { SUBMIT: 'submitting', BACK: '#session.workbench.open' } },
              submitting: {
                invoke: {
                  src: 'saveIntoNew',
                  input: ({ event }) => (event as EventOf<'SUBMIT'>).input,
                  onDone: [
                    { guard: 'newSaved', target: 'recoveryKey', actions: 'keepNewSaved' },
                    { guard: 'newMoveFailed', target: 'editing', actions: 'keepSaveFailure' },
                    { target: 'editing', actions: 'keepNewSaveErrors' },
                  ],
                  onError: '#session.failed',
                },
              },
              recoveryKey: { on: { KEY_SAVED: { target: '#session.workbench.open', actions: 'forgetKey' } } },
            },
          },
          saveSignIn: {
            initial: 'choosing',
            states: {
              choosing: {
                on: { SIGN_IN: { target: 'password', actions: 'chooseProfile' }, BACK: '#session.workbench.open' },
              },
              password: { on: { ATTEMPT: 'preparing', BACK: 'choosing' } },
              preparing: {
                invoke: {
                  src: 'prepareSave',
                  input: ({ context, event }) => ({
                    profileId: context.signingIn,
                    password: attemptOf(event).password,
                  }),
                  onDone: [
                    { guard: 'prepared', target: 'review', actions: 'keepOverview' },
                    { target: 'password', actions: 'keepSignInFailure' },
                  ],
                  onError: '#session.failed',
                },
              },
              review: { on: { SAVE: 'saving', BACK: 'cancelling' } },
              cancelling: {
                invoke: { src: 'cancelSave', onDone: '#session.workbench.open', onError: '#session.failed' },
              },
              saving: {
                invoke: {
                  src: 'saveIntoProfile',
                  input: ({ event }) => choicesOf(event),
                  onDone: [
                    { guard: 'savedOk', target: '#session.workbench.open', actions: 'keepSaved' },
                    { target: 'review', actions: 'keepSaveFailure' },
                  ],
                  onError: '#session.failed',
                },
              },
            },
          },
          locking: {
            invoke: { src: 'lock', onDone: { target: 'locked', actions: 'keep' }, onError: '#session.failed' },
          },
          locked: {
            on: { UNLOCK: 'unlocking', SIGN_OUT: '#session.signingOut' },
          },
          unlocking: {
            invoke: {
              src: 'unlock',
              input: ({ event }) => ({ password: unlockOf(event).password }),
              onDone: [
                { guard: 'signedIn', target: 'open', actions: 'keepSignedIn' },
                { target: 'locked', actions: 'keepSignInFailure' },
              ],
              onError: '#session.failed',
            },
          },
        },
      },
      signingOut: {
        invoke: {
          src: 'signOut',
          input: ({ event }) => ({ layout: signOutOf(event).layout }),
          onDone: 'loading',
          onError: 'failed',
        },
      },
      discarding: { invoke: { src: 'discard', onDone: 'closed', onError: 'failed' } },
      closed: { type: 'final' },
      failed: {},
    },
  });
}

export type SessionMachine = ReturnType<typeof createSessionMachine>;
