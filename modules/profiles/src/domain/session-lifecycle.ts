export type SessionState = 'start' | 'guest' | 'signedIn' | 'locked' | 'ending';
export type SessionEvent = 'startGuest' | 'recoverGuest' | 'signIn' | 'lock' | 'unlock' | 'endSession' | 'ended';

const TRANSITIONS: Readonly<Record<SessionState, Readonly<Partial<Record<SessionEvent, SessionState>>>>> = {
  start: { startGuest: 'guest', recoverGuest: 'guest', signIn: 'signedIn' },
  guest: { signIn: 'signedIn', endSession: 'ending' },
  signedIn: { lock: 'locked', endSession: 'ending' },
  locked: { unlock: 'signedIn', endSession: 'ending' },
  ending: { ended: 'start' },
};

export class InvalidTransitionError extends Error {
  public constructor(
    public readonly state: SessionState,
    public readonly event: SessionEvent,
  ) {
    super(`The event "${event}" is not allowed in the state "${state}".`);
    this.name = 'InvalidTransitionError';
  }
}

/** The state after an event; an event that is not allowed in the current state is rejected. */
export function transition(state: SessionState, event: SessionEvent): SessionState {
  const next = TRANSITIONS[state][event];
  if (next === undefined) throw new InvalidTransitionError(state, event);
  return next;
}
