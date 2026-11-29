import type { Profile } from '../domain/index.js';

/** The serialized form of one wrap of a profile's data key, as stored in `profile_key`. */
export interface StoredWrap {
  readonly kind: 'password' | 'recovery';
  readonly kdfParams: string;
  readonly wrappedKey: string;
}

export interface Credential {
  /** The password as a slow salted hash; the password itself is never stored. */
  readonly passwordHash: string;
  readonly wraps: readonly StoredWrap[];
  readonly staySignedIn: boolean;
}

export interface ProfileRepository {
  createTemporary(profile: Profile): void;
  /** Deletes the temporary profile and everything that belongs to it, and scrubs the freed space. */
  deleteTemporary(id: string): void;
  /** Overwrites the space freed by deleted rows so that no deleted content stays on disk. */
  scrub(): void;
  /** Temporary profiles created before the instant, oldest first. */
  findTemporaryBefore(instant: string): Profile[];
  /** Stores a permanent profile with its credential and key wraps in one transaction. */
  createPermanent(profile: Profile, credential: Credential): void;
  /** True when another profile uses the username; `exceptId` leaves one profile out (its own edit). */
  usernameExists(normalized: string, exceptId?: string): boolean;
  /** Permanent profiles, the default one first, then by creation. */
  listPermanent(): Profile[];
  /** A permanent profile with what sign-in needs: the password wrap, the failed attempts and its settings. */
  findPermanent(id: string): StoredProfile | undefined;
  /** Counts a wrong password; `lockedUntil` is the instant before which the next attempt is refused. */
  recordFailure(id: string, failedAttempts: number, lockedUntil: string | undefined): void;
  /** A successful sign-in or unlock: the failed attempts are reset. */
  recordSignIn(id: string, now: Date): void;
  /** Replaces the password hash and the password wrap (password reset) and resets the failed attempts. */
  replacePassword(id: string, passwordHash: string, wrap: StoredWrap): void;
  /** Turns "stay signed in" on or off; `deviceWrap` is the data key protected by the OS keychain, or none. */
  setStaySignedIn(id: string, enabled: boolean, deviceWrap: string | undefined): void;
  /** Stores or removes the keychain protected data key without changing the setting. */
  setDeviceWrap(id: string, deviceWrap: string | undefined): void;
  /** The profile signed in last with "stay signed in" and a keychain protected key. */
  findStaySignedIn(): { readonly profile: Profile; readonly deviceWrap: string } | undefined;
  /** Replaces the display name, username, avatar and about text of a permanent profile. */
  update(id: string, edit: ProfileUpdate): void;
  /** Replaces the recovery wrap of the data key; the old recovery key stops working. */
  replaceRecoveryWrap(id: string, wrap: StoredWrap): void;
  /** Deletes a permanent profile with everything that belongs to it and scrubs the freed space. */
  deletePermanent(id: string): void;
  /** Automatic lock after that many idle minutes, or none. */
  setAutoLock(id: string, minutes: number | undefined): void;
  /** The workspace and open tabs of the profile, kept as one opaque document. */
  saveLayout(id: string, layout: string): void;
}

/** The edited fields as they are stored: trimmed, the username normalized and an empty about text as an empty string. */
export interface ProfileUpdate {
  readonly displayName: string;
  readonly username: string;
  readonly avatar: string | undefined;
  readonly about: string;
}

export interface StoredProfile {
  readonly profile: Profile;
  readonly passwordHash: string;
  readonly wraps: readonly StoredWrap[];
  readonly failedAttempts: number;
  readonly lockedUntil: string | undefined;
  readonly staySignedIn: boolean;
  readonly autoLockMinutes: number | undefined;
  readonly layout: string | undefined;
}

/** Data keys live only in memory for guests; nothing here is ever written to disk. */
export interface KeyStore {
  generate(profileId: string): void;
  /** Keeps an existing data key (of a signed-in profile) in memory. */
  set(profileId: string, key: Uint8Array): void;
  get(profileId: string): Buffer | undefined;
  has(profileId: string): boolean;
  clear(profileId: string): void;
}

/** The data key protected by the operating system keychain (Electron safeStorage). */
export interface KeychainStore {
  isAvailable(): Promise<boolean>;
  /** The key as an opaque text that only this user on this machine can open again. */
  protect(key: Uint8Array): Promise<string>;
  unprotect(protectedKey: string): Promise<Buffer | undefined>;
}

export interface PasswordHasher {
  hash(password: string): string;
  verify(password: string, hash: string): boolean;
}

export interface NewKeys {
  readonly dataKey: Buffer;
  readonly recoveryKey: string;
  readonly wraps: readonly StoredWrap[];
}

/** Creates a data key and wraps it with the password and with a new recovery key. */
export interface KeyWrapper {
  createKeys(password: string): NewKeys;
  /** The data key from the wrap of that kind opened with the password or the recovery key; none when it does not fit. */
  unwrap(kind: StoredWrap['kind'], secret: string, wraps: readonly StoredWrap[]): Buffer | undefined;
  /** A new password wrap of an existing data key. */
  wrapPassword(dataKey: Uint8Array, password: string): StoredWrap;
  /** A new recovery key and the recovery wrap of an existing data key. */
  newRecovery(dataKey: Uint8Array): { readonly recoveryKey: string; readonly wrap: StoredWrap };
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}

/** Counts of what a guest session holds, per kind of element. */
export interface ContentSummary {
  readonly workspaces: number;
  readonly collections: number;
  readonly folders: number;
  readonly requests: number;
  readonly documents: number;
  readonly elements: number;
  readonly headerPresets: number;
}

export interface WorkspaceChoice {
  readonly id: string;
  readonly name: string;
}

/**
 * Where the guest content goes: `own` keeps every guest workspace as a workspace of the profile (a new profile),
 * `existing` and `new` merge everything into one workspace of an existing profile.
 */
export type MoveTarget =
  | { readonly kind: 'own' }
  | { readonly kind: 'existing'; readonly workspaceId: string }
  | { readonly kind: 'new'; readonly name: string };

export type ConflictKind = 'workspace' | 'collection' | 'folder' | 'request' | 'document' | 'element' | 'header preset';

/**
 * An element of the guest session that has the same name as one of the profile in the same place. Identifiers cannot
 * clash: every row keeps its own, which is unique in the whole database, and rows are moved, not copied.
 */
export interface Conflict {
  readonly id: string;
  readonly kind: ConflictKind;
  readonly name: string;
}

export type Resolution = 'keep-both' | 'replace' | 'skip';

export interface MoveRequest {
  readonly guestId: string;
  readonly profileId: string;
  readonly target: MoveTarget;
  /** The choice per conflict id; a conflict without a choice takes `fallback`. */
  readonly resolutions: Readonly<Record<string, Resolution>>;
  readonly fallback: Resolution;
  /** The data keys of the guest session and of the profile: encrypted values are re-encrypted from one to the other. */
  readonly keys: { readonly from: Uint8Array; readonly to: Uint8Array };
}

/** Moves the content of a guest session into a profile; everything in `move` happens inside one transaction. */
export interface GuestDataMover {
  summarize(guestId: string): ContentSummary;
  workspacesOf(profileId: string): WorkspaceChoice[];
  conflicts(guestId: string, profileId: string, target: MoveTarget): Conflict[];
  /** Runs the work in one write transaction; any error undoes everything the work wrote. */
  transaction<T>(work: () => T): T;
  /** Re-assigns the content, re-encrypts the encrypted values and deletes the guest session. */
  move(request: MoveRequest): void;
}

/** A session of a profile: a window of the application or a command-line login. */
export interface ActiveSession {
  readonly id: string;
  readonly profileId: string;
  readonly kind: 'window' | 'cli';
  readonly label: string;
  readonly startedAt: string;
}

export interface ProfileSessions {
  begin(profileId: string, kind: ActiveSession['kind'], label: string, now: Date): string;
  /** Ends a session; an unknown or already ended id is ignored. */
  end(id: string, now: Date): void;
  /** The sessions of the profile that have not ended, oldest first. */
  active(profileId: string): ActiveSession[];
  /** Ends the window sessions that began before the instant: their application process is gone. */
  endWindowsBefore(instant: Date, now: Date): void;
}

/** Everything that belongs to one profile as rows per table, ready to be written to an archive. */
export interface ProfileData {
  readonly tables: Readonly<Record<string, readonly Readonly<Record<string, unknown>>[]>>;
}

export interface ProfileDataStore {
  /** Every row of the profile in every table that belongs to it, without sessions and keychain protected keys. */
  read(profileId: string): ProfileData;
  /** Writes the rows in one transaction; any error undoes all of them. */
  restore(data: ProfileData): void;
}

/** Authenticated encryption of an archive with the profile's data key. */
export interface ArchiveSealer {
  seal(dataKey: Uint8Array, plaintext: string): SealedText;
  /** The text, or none when the key does not fit or the archive was changed. */
  open(dataKey: Uint8Array, sealed: SealedText): string | undefined;
}

export interface SealedText {
  readonly nonce: string;
  readonly tag: string;
  readonly ciphertext: string;
}
