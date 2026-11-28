import { transition, type Profile, type SessionState } from '../domain/index.js';
import {
  EndGuestSession,
  RecoverGuestSession,
  StartGuestSession,
  type GuestSessionDependencies,
} from './guest-session.js';

export interface SessionSnapshot {
  readonly state: SessionState;
  readonly profile: Profile | undefined;
  /** Guest sessions left by an earlier process that the user has not decided about yet. */
  readonly abandoned: number;
}

/** Holds the state of the running session and runs the use cases that change it. */
export class SessionService {
  private state: SessionState = 'start';
  private profile: Profile | undefined;
  private readonly start: StartGuestSession;
  private readonly end: EndGuestSession;
  private readonly recovery: RecoverGuestSession;
  private pending: number;

  public constructor(
    deps: GuestSessionDependencies,
    private readonly processStartedAt: Date,
  ) {
    this.start = new StartGuestSession(deps);
    this.end = new EndGuestSession(deps);
    this.recovery = new RecoverGuestSession(deps);
    this.pending = this.recovery.abandoned(processStartedAt).length;
  }

  public snapshot(): SessionSnapshot {
    return { state: this.state, profile: this.profile, abandoned: this.pending };
  }

  public startGuest(): SessionSnapshot {
    this.state = transition(this.state, 'startGuest');
    this.profile = this.start.execute();
    return this.snapshot();
  }

  /** Recovers the last abandoned guest session (the older ones are deleted). */
  public recover(): SessionSnapshot {
    this.state = transition(this.state, 'recoverGuest');
    this.profile = this.recovery.recoverLast(this.processStartedAt);
    this.pending = 0;
    return this.snapshot();
  }

  /** Declining the recovery deletes every abandoned guest session. */
  public declineRecovery(): SessionSnapshot {
    this.recovery.decline(this.processStartedAt);
    this.pending = 0;
    return this.snapshot();
  }

  /** Ends the guest session and deletes it. */
  public discard(): SessionSnapshot {
    this.state = transition(this.state, 'endSession');
    if (this.profile !== undefined) this.end.execute(this.profile.id);
    this.profile = undefined;
    this.state = transition(this.state, 'ended');
    return this.snapshot();
  }
}
