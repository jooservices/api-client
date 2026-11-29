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
import type {
  Conflict,
  GuestDataMover,
  KeychainStore,
  KeyWrapper,
  MoveTarget,
  PasswordHasher,
  ProfileSessions,
  StoredProfile,
} from './ports.js';
import { MoveFailedError, SaveGuestSession, type SaveChoices, type SaveOverview } from './save-guest-session.js';
import { ResetPasswordWithRecoveryKey, SignIn, type SignInRefusal } from './sign-in.js';
import { UnsavedItemsQuery } from './unsaved-items.js';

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
  readonly mover: GuestDataMover;
  readonly hasher: PasswordHasher;
  readonly wrapper: KeyWrapper;
  readonly keychain: KeychainStore;
  /** The sessions of the profiles; without it no session is recorded. */
  readonly sessions?: ProfileSessions;
}

export type ProfileCreation =
  | { readonly ok: true; readonly snapshot: SessionSnapshot; readonly recoveryKey: string }
  | { readonly ok: false; readonly errors: ProfileErrors };

/** A guest who signs in to save the session: the password was right, here is what would be saved and where to. */
export type SavePreparation = { readonly ok: true; readonly overview: SaveOverview } | SignInRefusal;

export type SaveIntoProfileOutcome =
  { readonly ok: true; readonly snapshot: SessionSnapshot } | { readonly ok: false; readonly moveFailed: string };

export type NewProfileSaveOutcome = ProfileCreation | { readonly ok: false; readonly moveFailed: string };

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
  private readonly saver: SaveGuestSession;
  private readonly unsaved: UnsavedItemsQuery;
  /** The profile whose password the guest typed to save the session into it, and its stored form. */
  private saving: StoredProfile | undefined;
  /** The record of this window's session while a profile is signed in. */
  private windowSession: string | undefined;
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
    this.saver = new SaveGuestSession(deps);
    this.unsaved = new UnsavedItemsQuery(deps.mover);
    this.pending = this.recovery.abandoned(processStartedAt).length;
    deps.sessions?.endWindowsBefore(processStartedAt, deps.clock.now());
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

  /** How many items the guest session holds; 0 outside a guest session. */
  public unsavedItems(): number {
    return this.state === 'guest' && this.profile !== undefined ? this.unsaved.count(this.profile.id) : 0;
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
    await this.afterOpen(result.profile.id, input.staySignedIn);
    return { ok: true, snapshot: this.snapshot(), recoveryKey: result.recoveryKey };
  }

  /** Creates a profile and saves the guest session into it in one transaction; the recovery key is returned once. */
  public async saveIntoNewProfile(input: CreateProfileInput): Promise<NewProfileSaveOutcome> {
    const guest = this.require(['guest'], 'signIn');
    const next = transition(this.state, 'signIn');
    const result = this.attempt(() => this.saver.intoNewProfile(guest.id, () => this.create.execute(input)));
    if (typeof result === 'string') return { ok: false, moveFailed: result };
    if (!result.ok) return result;
    this.state = next;
    this.profile = result.profile;
    this.deps.keys.set(result.profile.id, result.dataKey);
    result.dataKey.fill(0);
    await this.afterOpen(result.profile.id, input.staySignedIn);
    return { ok: true, snapshot: this.snapshot(), recoveryKey: result.recoveryKey };
  }

  /**
   * A guest who wants to save the session into an existing profile proves the password first; then the counts and the
   * workspaces of the profile are shown. The profile's data key stays in memory until the session is saved or cancelled.
   */
  public prepareSave(profileId: string, password: string): SavePreparation {
    const guest = this.require(['guest'], 'signIn');
    this.cancelSave();
    const result = this.signInCase.execute(profileId, password);
    if (!result.ok) return result;
    this.deps.keys.set(profileId, result.dataKey);
    result.dataKey.fill(0);
    this.saving = result.stored;
    return { ok: true, overview: this.saver.overview(guest.id, profileId) };
  }

  /** What would clash with the profile when the session is saved into that target. */
  public saveConflicts(target: MoveTarget): Conflict[] {
    const guest = this.require(['guest'], 'signIn');
    return this.saver.conflicts(guest.id, this.preparedProfile().profile.id, target);
  }

  /** Saves the guest session into the profile prepared with `prepareSave`; the profile is signed in afterwards. */
  public async saveIntoProfile(choices: SaveChoices): Promise<SaveIntoProfileOutcome> {
    const guest = this.require(['guest'], 'signIn');
    const stored = this.preparedProfile();
    const next = transition(this.state, 'signIn');
    const failure = this.attempt(() => {
      this.saver.intoExistingProfile(guest.id, stored.profile.id, choices);
    });
    if (typeof failure === 'string') return { ok: false, moveFailed: failure };
    this.state = next;
    this.saving = undefined;
    this.profile = stored.profile;
    this.deps.profiles.recordSignIn(stored.profile.id, this.deps.clock.now());
    await this.afterOpen(stored.profile.id, stored.staySignedIn);
    return { ok: true, snapshot: this.snapshot() };
  }

  /** Gives up saving: the typed password's data key leaves memory and the guest session goes on. */
  public cancelSave(): void {
    if (this.saving !== undefined) this.deps.keys.clear(this.saving.profile.id);
    this.saving = undefined;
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
    this.endWindowSession();
    this.profile = undefined;
    this.state = transition(this.state, 'ended');
    return this.snapshot();
  }

  /** The record of this window's session; the one that "end session" must turn into a sign-out. */
  public windowSessionId(): string | undefined {
    return this.windowSession;
  }

  /** The profile was edited: the session shows the stored fields again. */
  public reloadProfile(): SessionSnapshot {
    const profile = this.require(['signedIn'], 'lock');
    this.profile = this.storedOrThrow(profile.id).profile;
    return this.snapshot();
  }

  /** The profile was deleted: its keys leave memory and the window returns to the start screen. */
  public afterProfileRemoved(): SessionSnapshot {
    const profile = this.require(['signedIn', 'locked'], 'endSession');
    this.state = transition(this.state, 'endSession');
    this.deps.keys.clear(profile.id);
    this.windowSession = undefined;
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

  /** Runs the work of a save; `SaveGuestSession` turns every failure into a `MoveFailedError`, here it becomes its message. */
  private attempt<T>(work: () => T): T | string {
    try {
      return work();
    } catch (error) {
      return (error as MoveFailedError).message;
    }
  }

  private endWindowSession(): void {
    if (this.windowSession !== undefined) this.deps.sessions?.end(this.windowSession, this.deps.clock.now());
    this.windowSession = undefined;
  }

  private preparedProfile(): StoredProfile {
    if (this.saving === undefined) throw new InvalidTransitionError(this.state, 'signIn');
    return this.saving;
  }

  private stored(id: string): StoredProfile | undefined {
    return this.deps.profiles.findPermanent(id);
  }

  private storedOrThrow(id: string): StoredProfile {
    const found = this.stored(id);
    if (found === undefined) throw new Error('The profile no longer exists.');
    return found;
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
    await this.afterOpen(stored.profile.id, stored.staySignedIn);
  }

  /** Records this window's session and, for "stay signed in", refreshes the keychain copy of the data key. */
  private async afterOpen(id: string, staySignedIn: boolean): Promise<void> {
    const { keychain, keys, profiles, sessions, clock } = this.deps;
    this.windowSession ??= sessions?.begin(id, 'window', 'This window', clock.now());
    const dataKey = keys.get(id);
    if (staySignedIn && (await keychain.isAvailable()) && dataKey !== undefined)
      profiles.setDeviceWrap(id, await keychain.protect(dataKey));
  }
}
