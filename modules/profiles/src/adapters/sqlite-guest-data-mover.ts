import { unitOfWork, type Connection } from '@api-client/storage';
import type {
  Conflict,
  ContentSummary,
  GuestDataMover,
  IdGenerator,
  MoveRequest,
  MoveTarget,
  WorkspaceChoice,
} from '../application/index.js';
import { conflicts, summarize, workspacesOf } from './guest-content.js';
import { moveGuestSession } from './guest-move.js';
import type { EncryptedColumn } from './scoped-tables.js';

export interface GuestDataMoverOptions {
  readonly ids: IdGenerator;
  readonly now?: () => Date;
  /** Encrypted columns to re-encrypt; every module that stores encrypted values registers its columns here. */
  readonly encrypted?: readonly EncryptedColumn[];
}

/** Moves the content of a guest session into a profile with SQL over the profile scoped tables. */
export class SqliteGuestDataMover implements GuestDataMover {
  private readonly ids: IdGenerator;
  private readonly now: () => Date;
  private readonly encrypted: readonly EncryptedColumn[];

  public constructor(
    private readonly connection: Connection,
    options: GuestDataMoverOptions,
  ) {
    this.ids = options.ids;
    this.now = options.now ?? ((): Date => new Date());
    this.encrypted = options.encrypted ?? [];
  }

  public summarize(guestId: string): ContentSummary {
    return summarize(this.connection, guestId);
  }

  public workspacesOf(profileId: string): WorkspaceChoice[] {
    return workspacesOf(this.connection, profileId);
  }

  public conflicts(guestId: string, profileId: string, target: MoveTarget): Conflict[] {
    return conflicts(this.connection, guestId, profileId, target);
  }

  public transaction<T>(work: () => T): T {
    return unitOfWork(this.connection, work);
  }

  public move(request: MoveRequest): void {
    moveGuestSession({ connection: this.connection, ids: this.ids, now: this.now, encrypted: this.encrypted }, request);
  }
}
