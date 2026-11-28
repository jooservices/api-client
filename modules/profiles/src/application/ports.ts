import type { Profile } from '../domain/index.js';

export interface ProfileRepository {
  createTemporary(profile: Profile): void;
  /** Deletes the temporary profile and everything that belongs to it, and scrubs the freed space. */
  deleteTemporary(id: string): void;
  /** Temporary profiles created before the instant, oldest first. */
  findTemporaryBefore(instant: string): Profile[];
}

/** Data keys live only in memory for guests; nothing here is ever written to disk. */
export interface KeyStore {
  generate(profileId: string): void;
  has(profileId: string): boolean;
  clear(profileId: string): void;
}

export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  next(): string;
}
