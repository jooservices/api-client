import { assign, fromPromise, setup, type DoneActorEvent } from 'xstate';
import type { CreateInput, CreateResult, ProfileSummary, ProfilesApi } from '../profiles/api.js';
import type { SessionApi, SessionSnapshot } from './api.js';

interface SessionContext {
  readonly snapshot: SessionSnapshot;
  readonly profiles: readonly ProfileSummary[];
  readonly bannerCollapsed: boolean;
  readonly errors: Readonly<Record<string, string>>;
  readonly recoveryKey: string;
}

export type SessionMachineEvent =
  | { type: 'CONTINUE_AS_GUEST' }
  | { type: 'CREATE_PROFILE' }
  | { type: 'BACK' }
  | { type: 'SUBMIT'; input: CreateInput }
  | { type: 'KEY_SAVED' }
  | { type: 'RECOVER' }
  | { type: 'DECLINE' }
  | { type: 'COLLAPSE_BANNER' }
  | { type: 'CLOSE_REQUESTED' }
  | { type: 'CANCEL' }
  | { type: 'DISCARD' };

interface Loaded {
  readonly snapshot: SessionSnapshot;
  readonly profiles: readonly ProfileSummary[];
}

const snapshotOf = (event: unknown): SessionSnapshot => (event as DoneActorEvent<SessionSnapshot>).output;
const loadedOf = (event: unknown): Loaded => (event as DoneActorEvent<Loaded>).output;
const createdOf = (event: unknown): Extract<CreateResult, { ok: true }> =>
  resultOf(event) as Extract<CreateResult, { ok: true }>;
const refusedOf = (event: unknown): Extract<CreateResult, { ok: false }> =>
  resultOf(event) as Extract<CreateResult, { ok: false }>;
const resultOf = (event: unknown): CreateResult => (event as DoneActorEvent<CreateResult>).output;

/**
 * The start flow of a window: load the session and the profiles, offer the start screen, the profile creation or the
 * recovery of an abandoned guest session, show the workbench, and handle a close request while a guest session is active.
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
    },
    guards: {
      isGuest: ({ event }) => loadedOf(event).snapshot.state === 'guest',
      hasAbandoned: ({ event }) => loadedOf(event).snapshot.abandoned > 0,
      created: ({ event }) => resultOf(event).ok,
    },
  }).createMachine({
    id: 'session',
    context: {
      snapshot: { state: 'start', abandoned: 0 },
      profiles: [],
      bannerCollapsed: false,
      errors: {},
      recoveryKey: '',
    },
    initial: 'loading',
    states: {
      loading: {
        invoke: {
          src: 'load',
          onDone: [
            { guard: 'isGuest', target: 'workbench', actions: 'keepLoaded' },
            { guard: 'hasAbandoned', target: 'recovery', actions: 'keepLoaded' },
            { target: 'start', actions: 'keepLoaded' },
          ],
          onError: 'failed',
        },
      },
      start: { on: { CONTINUE_AS_GUEST: 'starting', CREATE_PROFILE: 'createProfile' } },
      starting: { invoke: { src: 'startGuest', onDone: { target: 'workbench', actions: 'keep' }, onError: 'failed' } },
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
        on: { COLLAPSE_BANNER: { actions: assign({ bannerCollapsed: true }) } },
        states: {
          open: { on: { CLOSE_REQUESTED: 'closing' } },
          closing: { on: { CANCEL: 'open', DISCARD: '#session.discarding' } },
        },
      },
      discarding: { invoke: { src: 'discard', onDone: 'closed', onError: 'failed' } },
      closed: { type: 'final' },
      failed: {},
    },
  });
}

export type SessionMachine = ReturnType<typeof createSessionMachine>;
