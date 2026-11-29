import type {
  Clock,
  Conflict,
  ContentSummary,
  GuestDataMover,
  KeyStore,
  MoveTarget,
  ProfileRepository,
  Resolution,
  WorkspaceChoice,
} from './ports.js';
import type { CreateProfileResult } from './create-profile.js';

export interface SaveGuestSessionDependencies {
  readonly mover: GuestDataMover;
  readonly profiles: Pick<ProfileRepository, 'scrub'>;
  readonly keys: KeyStore;
  readonly clock: Clock;
}

export interface SaveChoices {
  readonly target: MoveTarget;
  readonly resolutions: Readonly<Record<string, Resolution>>;
  readonly fallback: Resolution;
}

/** The move failed and was undone: nothing was written and the guest session is kept. */
export class MoveFailedError extends Error {
  public constructor(cause: unknown) {
    super(`The guest session could not be saved: ${cause instanceof Error ? cause.message : String(cause)}`);
    this.name = 'MoveFailedError';
  }
}

/** The content of a guest session overview for the user: counts, the profile's workspaces and the proposed new name. */
export interface SaveOverview {
  readonly summary: ContentSummary;
  readonly workspaces: readonly WorkspaceChoice[];
  readonly newWorkspaceName: string;
}

/**
 * Saves a guest session into a profile (FR-ACC-04): everything the guest created is re-assigned in one transaction,
 * encrypted values are re-encrypted with the profile key, and the guest session is gone. If anything fails nothing is
 * written and the guest session is kept.
 */
export class SaveGuestSession {
  public constructor(private readonly deps: SaveGuestSessionDependencies) {}

  /** Counts per kind of element, the workspaces of the profile and the name proposed for a new workspace. */
  public overview(guestId: string, profileId: string): SaveOverview {
    const { mover } = this.deps;
    return {
      summary: mover.summarize(guestId),
      workspaces: mover.workspacesOf(profileId),
      newWorkspaceName: this.newWorkspaceName(),
    };
  }

  /** What would clash with the profile if the session were saved into that target. */
  public conflicts(guestId: string, profileId: string, target: MoveTarget): Conflict[] {
    return this.deps.mover.conflicts(guestId, profileId, target);
  }

  /** Saves the session into an existing profile whose data key is in memory. */
  public intoExistingProfile(guestId: string, profileId: string, choices: SaveChoices): void {
    const { mover, keys } = this.deps;
    const from = keys.get(guestId);
    const to = keys.get(profileId);
    this.undoOnFailure(() => {
      if (from === undefined || to === undefined)
        throw new Error('The data key of the session or the profile is missing.');
      mover.transaction(() => {
        mover.move({ guestId, profileId, ...choices, keys: { from, to } });
      });
    });
    this.finish(guestId);
  }

  /**
   * Creates a profile and saves the session into it, all in one transaction: if the move fails the profile is not
   * created either. A refused form writes nothing and is returned as it is.
   */
  public intoNewProfile(guestId: string, create: () => CreateProfileResult): CreateProfileResult {
    const { mover, keys } = this.deps;
    const from = keys.get(guestId);
    const result = this.undoOnFailure(() =>
      mover.transaction(() => {
        const created = create();
        if (!created.ok) return created;
        if (from === undefined) throw new Error('The data key of the guest session is missing.');
        mover.move({
          guestId,
          profileId: created.profile.id,
          target: { kind: 'own' },
          resolutions: {},
          fallback: 'keep-both',
          keys: { from, to: created.dataKey },
        });
        return created;
      }),
    );
    if (result.ok) this.finish(guestId);
    return result;
  }

  /** The proposed name of the workspace that receives the session: "Guest session" and the date. */
  public newWorkspaceName(): string {
    return `Guest session ${this.deps.clock.now().toISOString().slice(0, 10)}`;
  }

  private finish(guestId: string): void {
    this.deps.keys.clear(guestId);
    this.deps.profiles.scrub();
  }

  private undoOnFailure<T>(work: () => T): T {
    try {
      return work();
    } catch (error) {
      throw new MoveFailedError(error);
    }
  }
}
