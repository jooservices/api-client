import {
  normalizeUsername,
  passwordProblem,
  validateEdit,
  type Profile,
  type ProfileEdit,
  type ProfileErrors,
} from '../domain/index.js';
import { decodeArchive, encodeArchive } from './archive.js';
import type {
  ActiveSession,
  ArchiveSealer,
  Clock,
  KeyWrapper,
  PasswordHasher,
  ProfileData,
  ProfileDataStore,
  ProfileRepository,
  ProfileSessions,
} from './ports.js';
import { SignIn, type SignInRefusal } from './sign-in.js';

export interface ManageProfileDependencies {
  readonly profiles: ProfileRepository;
  readonly wrapper: KeyWrapper;
  readonly hasher: PasswordHasher;
  readonly clock: Clock;
  readonly sessions: ProfileSessions;
  readonly data: ProfileDataStore;
  readonly sealer: ArchiveSealer;
}

export type UpdateResult =
  { readonly ok: true; readonly profile: Profile } | { readonly ok: false; readonly errors: ProfileErrors };

export type ChangePasswordResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'weak-password'; readonly problem: string }
  | SignInRefusal;

export type RecoveryKeyResult = { readonly ok: true; readonly recoveryKey: string } | SignInRefusal;

export type DeleteResult =
  { readonly ok: true } | { readonly ok: false; readonly reason: 'username-mismatch' } | SignInRefusal;

export type ExportResult = { readonly ok: true; readonly text: string; readonly fileName: string } | SignInRefusal;

export type ImportFailure = 'invalid-archive' | 'wrong-password' | 'username-taken' | 'already-exists';

export type ImportResult =
  { readonly ok: true; readonly profile: Profile } | { readonly ok: false; readonly reason: ImportFailure };

type Row = Readonly<Record<string, unknown>>;

/** The row of the profile in the archive, with its sign-in state reset and the default flag decided by the receiver. */
const arrivingRow = (row: Row, isDefault: boolean): Row => ({
  ...row,
  is_default: isDefault ? 1 : 0,
  failed_attempts: 0,
  locked_until: null,
  stay_signed_in: 0,
});

const parseData = (text: string): ProfileData | undefined => {
  try {
    const parsed = JSON.parse(text) as { tables?: unknown };
    return typeof parsed.tables === 'object' && parsed.tables !== null ? (parsed as ProfileData) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * What the owner of a signed-in profile manages: the profile fields, the password, the recovery key, the export and
 * the deletion. Every change that touches the keys asks for the current password first, with the same delays after
 * wrong passwords as the sign-in.
 */
export class ManageProfile {
  private readonly signIn: SignIn;

  public constructor(private readonly deps: ManageProfileDependencies) {
    this.signIn = new SignIn(deps);
  }

  public update(id: string, edit: ProfileEdit): UpdateResult {
    const { profiles } = this.deps;
    const errors = validateEdit(edit, (username) => profiles.usernameExists(username, id));
    if (Object.keys(errors).length > 0) return { ok: false, errors };
    profiles.update(id, {
      displayName: edit.displayName.trim(),
      username: normalizeUsername(edit.username),
      avatar: edit.avatar,
      about: (edit.about ?? '').trim(),
    });
    return { ok: true, profile: (profiles.findPermanent(id) as { profile: Profile }).profile };
  }

  /** Only the wrap of the data key changes: nothing that is encrypted with the data key is touched. */
  public changePassword(id: string, current: string, next: string): ChangePasswordResult {
    const problem = passwordProblem(next);
    if (problem !== undefined) return { ok: false, reason: 'weak-password', problem };
    const checked = this.signIn.execute(id, current);
    if (!checked.ok) return checked;
    const { profiles, hasher, wrapper } = this.deps;
    profiles.replacePassword(id, hasher.hash(next), wrapper.wrapPassword(checked.dataKey, next));
    checked.dataKey.fill(0);
    return { ok: true };
  }

  /** A new recovery key, shown once; the old one no longer opens the data key. */
  public regenerateRecoveryKey(id: string, password: string): RecoveryKeyResult {
    const checked = this.signIn.execute(id, password);
    if (!checked.ok) return checked;
    const fresh = this.deps.wrapper.newRecovery(checked.dataKey);
    checked.dataKey.fill(0);
    this.deps.profiles.replaceRecoveryWrap(id, fresh.wrap);
    return { ok: true, recoveryKey: fresh.recoveryKey };
  }

  /** Deletes the profile and everything of it; the username must be typed to confirm. */
  public remove(id: string, typedUsername: string, password: string): DeleteResult {
    const stored = this.deps.profiles.findPermanent(id);
    if (stored === undefined) return { ok: false, reason: 'unknown-profile' };
    if (normalizeUsername(typedUsername) !== stored.profile.username) return { ok: false, reason: 'username-mismatch' };
    const checked = this.signIn.execute(id, password);
    if (!checked.ok) return checked;
    checked.dataKey.fill(0);
    this.deps.profiles.deletePermanent(id);
    return { ok: true };
  }

  /** An encrypted archive of the profile: it opens with the password of the profile on any installation. */
  public exportArchive(id: string, password: string): ExportResult {
    const checked = this.signIn.execute(id, password);
    if (!checked.ok) return checked;
    const { data, sealer } = this.deps;
    const sealed = sealer.seal(checked.dataKey, JSON.stringify(data.read(id)));
    checked.dataKey.fill(0);
    return {
      ok: true,
      text: encodeArchive(checked.stored.wraps, sealed),
      fileName: `${String(checked.stored.profile.username)}.apiclient-profile`,
    };
  }

  /** Opens an archive with its password: the stored profile row and the content, or the reason it cannot be read. */
  private openArchive(
    text: string,
    password: string,
  ): { readonly row: Row; readonly content: ProfileData } | ImportFailure {
    const { wrapper, sealer } = this.deps;
    const archive = decodeArchive(text);
    if (archive === undefined) return 'invalid-archive';
    const dataKey = wrapper.unwrap('password', password, archive.wraps);
    if (dataKey === undefined) return 'wrong-password';
    const plain = sealer.open(dataKey, archive.sealed);
    dataKey.fill(0);
    const content = plain === undefined ? undefined : parseData(plain);
    const row = content?.tables['profile']?.[0];
    return content === undefined || row === undefined ? 'invalid-archive' : { row, content };
  }

  /** Recreates a profile from an archive; the username and the id must not exist on this installation. */
  public importArchive(text: string, password: string): ImportResult {
    const { profiles, data } = this.deps;
    const opened = this.openArchive(text, password);
    if (typeof opened === 'string') return { ok: false, reason: opened };
    const { row, content } = opened;
    if (profiles.usernameExists(normalizeUsername(String(row['username']))))
      return { ok: false, reason: 'username-taken' };
    if (profiles.findPermanent(String(row['id'])) !== undefined) return { ok: false, reason: 'already-exists' };
    try {
      data.restore({
        tables: { ...content.tables, profile: [arrivingRow(row, profiles.listPermanent().length === 0)] },
      });
    } catch {
      return { ok: false, reason: 'invalid-archive' };
    }
    return { ok: true, profile: (profiles.findPermanent(String(row['id'])) as { profile: Profile }).profile };
  }

  public sessionsOf(id: string): ActiveSession[] {
    return this.deps.sessions.active(id);
  }

  /** Ends one session of the profile; false when the session is not one of its active sessions. */
  public endSession(id: string, sessionId: string): boolean {
    if (!this.deps.sessions.active(id).some((session) => session.id === sessionId)) return false;
    this.deps.sessions.end(sessionId, this.deps.clock.now());
    return true;
  }
}
