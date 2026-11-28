import { newGuestProfile, type Profile } from '../domain/index.js';
import type { Clock, IdGenerator, KeyStore, ProfileRepository } from './ports.js';

export interface GuestSessionDependencies {
  readonly profiles: ProfileRepository;
  readonly keys: KeyStore;
  readonly clock: Clock;
  readonly ids: IdGenerator;
}

/** Starts a guest session: a temporary profile with a data key that exists only in memory. */
export class StartGuestSession {
  public constructor(private readonly deps: GuestSessionDependencies) {}

  public execute(): Profile {
    const profile = newGuestProfile(this.deps.ids.next(), this.deps.clock.now());
    this.deps.profiles.createTemporary(profile);
    this.deps.keys.generate(profile.id);
    return profile;
  }
}

/** Ends a guest session: the key is dropped and the profile with its content is deleted and scrubbed. */
export class EndGuestSession {
  public constructor(private readonly deps: Pick<GuestSessionDependencies, 'profiles' | 'keys'>) {}

  public execute(profileId: string): void {
    this.deps.keys.clear(profileId);
    this.deps.profiles.deleteTemporary(profileId);
  }
}

/**
 * Crash recovery (OD-03): guest sessions left by an earlier process are offered once; the user recovers the last one
 * or declines, and declining deletes them. The data key of a crashed session was never stored, so a recovered
 * session gets a new key.
 */
export class RecoverGuestSession {
  public constructor(private readonly deps: Pick<GuestSessionDependencies, 'profiles' | 'keys'>) {}

  /** The sessions left by earlier processes, oldest first. */
  public abandoned(processStartedAt: Date): Profile[] {
    return this.deps.profiles.findTemporaryBefore(processStartedAt.toISOString());
  }

  /** Recovers the most recent abandoned session and deletes the older ones; undefined when there is none. */
  public recoverLast(processStartedAt: Date): Profile | undefined {
    const found = this.abandoned(processStartedAt);
    const last = found.at(-1);
    if (last === undefined) return undefined;
    for (const older of found.slice(0, -1)) this.deps.profiles.deleteTemporary(older.id);
    this.deps.keys.generate(last.id);
    return last;
  }

  /** Declining deletes every abandoned session. */
  public decline(processStartedAt: Date): number {
    const found = this.abandoned(processStartedAt);
    for (const profile of found) this.deps.profiles.deleteTemporary(profile.id);
    return found.length;
  }
}
