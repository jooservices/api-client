import { assign, fromPromise, setup, type DoneActorEvent } from 'xstate';
import type { SessionApi, SessionSnapshot } from './api.js';

interface SessionContext {
  readonly snapshot: SessionSnapshot | undefined;
  readonly bannerCollapsed: boolean;
}

type SessionMachineEvent =
  | { type: 'CONTINUE_AS_GUEST' }
  | { type: 'RECOVER' }
  | { type: 'DECLINE' }
  | { type: 'COLLAPSE_BANNER' }
  | { type: 'CLOSE_REQUESTED' }
  | { type: 'CANCEL' }
  | { type: 'DISCARD' };

/**
 * The start flow of a window: load the session, offer the start screen or the recovery of an abandoned guest session,
 * show the workbench, and handle a close request while a guest session is active.
 */
export function createSessionMachine(api: SessionApi) {
  return setup({
    types: { context: {} as SessionContext, events: {} as SessionMachineEvent },
    actors: {
      load: fromPromise(() => api.get()),
      startGuest: fromPromise(() => api.startGuest()),
      recover: fromPromise(() => api.recover()),
      decline: fromPromise(() => api.declineRecovery()),
      discard: fromPromise(() => api.discardAndQuit()),
    },
    actions: {
      keep: assign({ snapshot: ({ event }) => (event as unknown as DoneActorEvent<SessionSnapshot>).output }),
    },
    guards: {
      isGuest: ({ event }) => (event as unknown as DoneActorEvent<SessionSnapshot>).output.state === 'guest',
      hasAbandoned: ({ event }) => (event as unknown as DoneActorEvent<SessionSnapshot>).output.abandoned > 0,
    },
  }).createMachine({
    id: 'session',
    context: { snapshot: undefined, bannerCollapsed: false },
    initial: 'loading',
    states: {
      loading: {
        invoke: {
          src: 'load',
          onDone: [
            { guard: 'isGuest', target: 'workbench', actions: 'keep' },
            { guard: 'hasAbandoned', target: 'recovery', actions: 'keep' },
            { target: 'start', actions: 'keep' },
          ],
          onError: 'failed',
        },
      },
      start: { on: { CONTINUE_AS_GUEST: 'starting' } },
      starting: { invoke: { src: 'startGuest', onDone: { target: 'workbench', actions: 'keep' }, onError: 'failed' } },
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
