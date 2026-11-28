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
  /** Temporary profiles created before the instant, oldest first. */
  findTemporaryBefore(instant: string): Profile[];
  /** Stores a permanent profile with its credential and key wraps in one transaction. */
  createPermanent(profile: Profile, credential: Credential): void;
  usernameExists(normalized: string): boolean;
  /** Permanent profiles, the default one first, then by creation. */
  listPermanent(): Profile[];
}

/** Data keys live only in memory for guests; nothing here is ever written to disk. */
export interface KeyStore {
  generate(profileId: string): void;
  /** Keeps an existing data key (of a signed-in profile) in memory. */
  set(profileId: string, key: Uint8Array): void;
  has(profileId: string): boolean;
  clear(profileId: string): void;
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
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
