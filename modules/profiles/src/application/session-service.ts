import { transition, type Profile, type ProfileErrors, type ProfileForm, type SessionState } from '../domain/index.js';
import { CreateProfile, checkProfileForm, type CreateProfileInput, type FormCheck } from './create-profile.js';
import {
  EndGuestSession,
  RecoverGuestSession,
  StartGuestSession,
  type GuestSessionDependencies,
} from './guest-session.js';
import type { KeyWrapper, PasswordHasher } from './ports.js';

export interface SessionSnapshot {
  readonly state: SessionState;
  readonly profile: Profile | undefined;
  /** Guest sessions left by an earlier process that the user has not decided about yet. */
  readonly abandoned: number;
}

export interface AccountDependencies {
  readonly hasher: PasswordHasher;
  readonly wrapper: KeyWrapper;
}

export type ProfileCreation =
  | { readonly ok: true; readonly snapshot: SessionSnapshot; readonly recoveryKey: string }
  | { readonly ok: false; readonly errors: ProfileErrors };

/** Holds the state of the running session and runs the use cases that change it. */
export class SessionService {
  private state: SessionState = 'start';
  private profile: Profile | undefined;
  private readonly start: StartGuestSession;
  private readonly end: EndGuestSession;
  private readonly recovery: RecoverGuestSession;
  private readonly create: CreateProfile;
  private pending: number;

  public constructor(
    private readonly deps: GuestSessionDependencies & AccountDependencies,
    private readonly processStartedAt: Date,
  ) {
    this.start = new StartGuestSession(deps);
    this.end = new EndGuestSession(deps);
    this.recovery = new RecoverGuestSession(deps);
    this.create = new CreateProfile(deps);
    this.pending = this.recovery.abandoned(processStartedAt).length;
  }

  public snapshot(): SessionSnapshot {
    return { state: this.state, profile: this.profile, abandoned: this.pending };
  }

  /** The permanent profiles for the start screen, the default one first. */
  public listProfiles(): Profile[] {
    return this.deps.profiles.listPermanent();
  }

  /** Validates the form while the user types. */
  public checkForm(form: ProfileForm): FormCheck {
    return checkProfileForm(this.deps.profiles, form);
  }

  /** Creates a profile and signs it in; the recovery key is returned once and never stored. */
  public createProfile(input: CreateProfileInput): ProfileCreation {
    const next = transition(this.state, 'signIn');
    const result = this.create.execute(input);
    if (!result.ok) return result;
    this.state = next;
    this.profile = result.profile;
    this.deps.keys.set(result.profile.id, result.dataKey);
    result.dataKey.fill(0);
    return { ok: true, snapshot: this.snapshot(), recoveryKey: result.recoveryKey };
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
