import type { Invoke } from '@api-client/ipc';
import type { Bridge } from '../app.js';
import type { SessionSnapshot } from '../features/start/api.js';

export const guestProfile = { id: 'p1', name: 'Guest', isTemporary: true, createdAt: '2026-11-28T10:00:00.000Z' };

export interface Fake {
  readonly bridge: Bridge;
  readonly calls: string[];
  /** The requests of every call, in order, as `[channel, request]`. */
  readonly requests: [string, unknown][];
  close(): void;
  /** Tells the window that the appearance of the system changed. */
  appearance(next: string): void;
}

export interface FakeOptions {
  readonly failOn?: string;
  readonly answers?: Readonly<Record<string, (request: unknown) => unknown>>;
}

/** A bridge whose answers come from a script: the first `session.get` returns `initial`. */
export function fake(initial: SessionSnapshot, options: FakeOptions = {}): Fake {
  const calls: string[] = [];
  const requests: [string, unknown][] = [];
  let closeListener: (() => void) | undefined;
  let appearanceListener: ((appearance: unknown) => void) | undefined;
  const results: Record<string, unknown> = {
    'profiles.list': { profiles: [] },
    'workspaces.list': { recent: [], all: [] },
    'session.startGuest': { state: 'guest', profile: guestProfile, abandoned: 0 },
    'session.recover': { state: 'guest', profile: guestProfile, abandoned: 0 },
    'session.declineRecovery': { state: 'start', abandoned: 0 },
    'session.discardAndQuit': { state: 'start', abandoned: 0 },
    'session.get': initial,
    'request.methods.list': { methods: [] },
    'request.methods.remember': { methods: [] },
    'auth.types': { types: [] },
    'auth.get': { config: { type: 'inherit', fields: {} } },
    'auth.effective': { source: 'none', headers: [] },
  };
  const invoke: Invoke = (channel, request) => {
    calls.push(channel);
    requests.push([channel, request]);
    if (channel === options.failOn) return Promise.resolve({ ok: false, code: 'HANDLER_FAILED' });
    const answer = options.answers?.[channel];
    return Promise.resolve({ ok: true, value: answer === undefined ? results[channel] : answer(request) });
  };
  return {
    calls,
    requests,
    bridge: {
      invoke,
      onCloseRequested: (listener) => {
        closeListener = listener;
        return () => {
          closeListener = undefined;
        };
      },
      onAppearanceChanged: (listener) => {
        appearanceListener = listener;
        return () => {
          appearanceListener = undefined;
        };
      },
    },
    close: () => {
      closeListener?.();
    },
    appearance: (next) => {
      appearanceListener?.(next);
    },
  };
}

export const START: SessionSnapshot = { state: 'start', abandoned: 0 };
