import {
  InvalidTransitionError,
  transition,
  type Profile,
  type ProfileErrors,
  type ProfileForm,
  type SessionEvent,
  type SessionState,
} from '../domain/index.js';
import { CreateProfile, checkProfileForm, type CreateProfileInput, type FormCheck } from './create-profile.js';
import {
  EndGuestSession,
  RecoverGuestSession,
  StartGuestSession,
  type GuestSessionDependencies,
} from './guest-session.js';
import type { KeychainStore, KeyWrapper, PasswordHasher, StoredProfile } from './ports.js';
import { ResetPasswordWithRecoveryKey, SignIn, type SignInRefusal } from './sign-in.js';

export interface SessionSnapshot {
  readonly state: SessionState;
  readonly profile: Profile | undefined;
  /** Guest sessions left by an earlier process that the user has not decided about yet. */
  readonly abandoned: number;
  /** Settings of the signed-in profile; absent for guests and before sign-in. */
  readonly staySignedIn?: boolean;
  readonly autoLockMinutes?: number | undefined;
  /** The workspace and tabs the profile had open when it was last signed out or locked. */
  readonly layout?: string | undefined;
}

export interface AccountDependencies {
  readonly hasher: PasswordHasher;
  readonly wrapper: KeyWrapper;
  readonly keychain: KeychainStore;
}

export type ProfileCreation =
  | { readonly ok: true; readonly snapshot: SessionSnapshot; readonly recoveryKey: string }
  | { readonly ok: false; readonly errors: ProfileErrors };

export type SignInOutcome = { readonly ok: true; readonly snapshot: SessionSnapshot } | SignInRefusal;

export type ResetOutcome =
  | { readonly ok: true; readonly snapshot: SessionSnapshot }
  | { readonly ok: false; readonly reason: 'unknown-profile' | 'wrong-recovery-key' }
  | { readonly ok: false; readonly reason: 'weak-password'; readonly problem: string };

export type StayOutcome =
  | { readonly ok: true; readonly snapshot: SessionSnapshot }
  | { readonly ok: false; readonly reason: 'keychain-unavailable' };

/** Holds the state of the running session and runs the use cases that change it. */
export class SessionService {
  private state: SessionState = 'start';
  private profile: Profile | undefined;
  private readonly start: StartGuestSession;
  private readonly end: EndGuestSession;
  private readonly recovery: RecoverGuestSession;
  private readonly create: CreateProfile;
  private readonly signInCase: SignIn;
  private readonly reset: ResetPasswordWithRecoveryKey;
  private pending: number;

  public constructor(
    private readonly deps: GuestSessionDependencies & AccountDependencies,
    private readonly processStartedAt: Date,
  ) {
    this.start = new StartGuestSession(deps);
    this.end = new EndGuestSession(deps);
    this.recovery = new RecoverGuestSession(deps);
    this.create = new CreateProfile(deps);
    this.signInCase = new SignIn(deps);
    this.reset = new ResetPasswordWithRecoveryKey(deps);
    this.pending = this.recovery.abandoned(processStartedAt).length;
  }

  public snapshot(): SessionSnapshot {
    const base = { state: this.state, profile: this.profile, abandoned: this.pending };
    const stored = this.state === 'signedIn' && this.profile !== undefined ? this.stored(this.profile.id) : undefined;
    if (stored === undefined) return base;
    return {
      ...base,
      staySignedIn: stored.staySignedIn,
      autoLockMinutes: stored.autoLockMinutes,
      layout: stored.layout,
    };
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
  public async createProfile(input: CreateProfileInput): Promise<ProfileCreation> {
    const next = transition(this.state, 'signIn');
    const result = this.create.execute(input);
    if (!result.ok) return result;
    this.state = next;
    this.profile = result.profile;
    this.deps.keys.set(result.profile.id, result.dataKey);
    result.dataKey.fill(0);
    await this.keepForNextStart(result.profile.id, input.staySignedIn);
    return { ok: true, snapshot: this.snapshot(), recoveryKey: result.recoveryKey };
  }

  /** Signs a profile in with its password; wrong passwords are counted and delayed. */
  public async signIn(profileId: string, password: string): Promise<SignInOutcome> {
    const next = this.fromStart();
    const result = this.signInCase.execute(profileId, password);
    if (!result.ok) return result;
    this.state = next;
    await this.open(result.stored, result.dataKey);
    return { ok: true, snapshot: this.snapshot() };
  }

  /** Sets a new password with the recovery key and signs the profile in. */
  public async resetPassword(profileId: string, recoveryKey: string, newPassword: string): Promise<ResetOutcome> {
    const next = this.fromStart();
    const result = this.reset.execute(profileId, recoveryKey, newPassword);
    if (!result.ok) return result;
    this.state = next;
    await this.open(result.stored, result.dataKey);
    return { ok: true, snapshot: this.snapshot() };
  }

  /** Opens the profile that asked to stay signed in, with its data key from the OS keychain. */
  public async resumeStaySignedIn(): Promise<SessionSnapshot | undefined> {
    const { profiles, keychain } = this.deps;
    if (this.state !== 'start' || !(await keychain.isAvailable())) return undefined;
    const found = profiles.findStaySignedIn();
    if (found === undefined) return undefined;
    const dataKey = await keychain.unprotect(found.deviceWrap);
    const stored = profiles.findPermanent(found.profile.id);
    if (dataKey === undefined || stored === undefined) {
      profiles.setDeviceWrap(found.profile.id, undefined);
      return undefined;
    }
    this.state = transition(this.state, 'signIn');
    profiles.recordSignIn(found.profile.id, this.deps.clock.now());
    await this.open(stored, dataKey);
    return this.snapshot();
  }

  /** Locks the profile: its data key is wiped from memory until the password is entered again. */
  public lock(): SessionSnapshot {
    const profile = this.require(['signedIn'], 'lock');
    this.state = transition(this.state, 'lock');
    this.deps.keys.clear(profile.id);
    return this.snapshot();
  }

  public async unlock(password: string): Promise<SignInOutcome> {
    const profile = this.require(['locked'], 'unlock');
    const result = this.signInCase.execute(profile.id, password);
    if (!result.ok) return result;
    this.state = transition(this.state, 'unlock');
    await this.open(result.stored, result.dataKey);
    return { ok: true, snapshot: this.snapshot() };
  }

  /** Signs the profile out: the key is wiped and the next start no longer opens it directly. */
  public signOut(): SessionSnapshot {
    const profile = this.require(['signedIn', 'locked'], 'endSession');
    this.state = transition(this.state, 'endSession');
    this.deps.keys.clear(profile.id);
    this.deps.profiles.setDeviceWrap(profile.id, undefined);
    this.profile = undefined;
    this.state = transition(this.state, 'ended');
    return this.snapshot();
  }

  /** Turns "stay signed in" on (the data key goes to the OS keychain) or off (the keychain entry is removed). */
  public async setStaySignedIn(enabled: boolean): Promise<StayOutcome> {
    const { profiles, keychain, keys } = this.deps;
    const profile = this.require(['signedIn'], 'lock');
    const dataKey = keys.get(profile.id);
    if (!enabled) {
      profiles.setStaySignedIn(profile.id, false, undefined);
      return { ok: true, snapshot: this.snapshot() };
    }
    if (!(await keychain.isAvailable()) || dataKey === undefined) return { ok: false, reason: 'keychain-unavailable' };
    profiles.setStaySignedIn(profile.id, true, await keychain.protect(dataKey));
    return { ok: true, snapshot: this.snapshot() };
  }

  /** Automatic lock after that many idle minutes; none turns it off (the default). */
  public setAutoLock(minutes: number | undefined): SessionSnapshot {
    this.deps.profiles.setAutoLock(this.require(['signedIn'], 'lock').id, minutes);
    return this.snapshot();
  }

  /** Remembers the workspace and tabs so that the next sign-in opens them again. */
  public saveLayout(layout: string): void {
    this.deps.profiles.saveLayout(this.require(['signedIn'], 'lock').id, layout);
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

  private stored(id: string): StoredProfile | undefined {
    return this.deps.profiles.findPermanent(id);
  }

  /** A profile signs in only from the start screen; a guest session is saved into a profile by its own use case. */
  private fromStart(): SessionState {
    if (this.state !== 'start') throw new InvalidTransitionError(this.state, 'signIn');
    return transition(this.state, 'signIn');
  }

  /** The session's profile when the state is one of those allowed for the event; anything else is rejected. */
  private require(allowed: readonly SessionState[], event: SessionEvent): Profile {
    if (!allowed.includes(this.state) || this.profile === undefined)
      throw new InvalidTransitionError(this.state, event);
    return this.profile;
  }

  /** Makes the profile the session's: the data key stays in memory only, and the keychain copy is refreshed. */
  private async open(stored: StoredProfile, dataKey: Buffer): Promise<void> {
    this.profile = stored.profile;
    this.deps.keys.set(stored.profile.id, dataKey);
    dataKey.fill(0);
    await this.keepForNextStart(stored.profile.id, stored.staySignedIn);
  }

  private async keepForNextStart(id: string, staySignedIn: boolean): Promise<void> {
    const { keychain, keys, profiles } = this.deps;
    const dataKey = keys.get(id);
    if (staySignedIn && (await keychain.isAvailable()) && dataKey !== undefined)
      profiles.setDeviceWrap(id, await keychain.protect(dataKey));
  }
}
