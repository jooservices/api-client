import { recordChange, unitOfWork, type Connection } from '@api-client/storage';
import type {
  ChangelogEntry,
  ChangelogRepository,
  ChangeNotices,
  Transaction,
  TrashItem,
  TrashRepository,
  UndoRecords,
} from '../application/index.js';

interface EntryRow {
  id: string;
  workspace_id: string;
  collection_id: string;
  at: string;
  profile_name: string;
  summary: string;
  reverted_to: string | null;
  changes: string;
}

const ENTRY_COLUMNS = 'id, workspace_id, collection_id, at, profile_name, summary, reverted_to, changes';

const toEntry = (row: EntryRow): ChangelogEntry => ({
  id: row.id,
  workspaceId: row.workspace_id,
  collectionId: row.collection_id,
  at: row.at,
  profileName: row.profile_name,
  summary: row.summary,
  revertedTo: row.reverted_to ?? undefined,
  changes: JSON.parse(row.changes) as ChangelogEntry['changes'],
});

export class SqliteChangelogRepository implements ChangelogRepository {
  public constructor(private readonly connection: Connection) {}

  public append(entry: ChangelogEntry): void {
    this.connection
      .prepare(`INSERT INTO changelog_entry (${ENTRY_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        entry.id,
        entry.workspaceId,
        entry.collectionId,
        entry.at,
        entry.profileName,
        entry.summary,
        entry.revertedTo ?? null,
        JSON.stringify(entry.changes),
      );
  }

  public list(collectionId: string, limit: number): ChangelogEntry[] {
    return (
      this.connection
        .prepare(`SELECT ${ENTRY_COLUMNS} FROM changelog_entry WHERE collection_id = ? ORDER BY seq DESC LIMIT ?`)
        .all(collectionId, limit) as EntryRow[]
    ).map(toEntry);
  }

  public find(id: string): ChangelogEntry | undefined {
    const row = this.connection.prepare(`SELECT ${ENTRY_COLUMNS} FROM changelog_entry WHERE id = ?`).get(id) as
      EntryRow | undefined;
    return row === undefined ? undefined : toEntry(row);
  }

  public newerThan(collectionId: string, id: string): ChangelogEntry[] {
    return (
      this.connection
        .prepare(
          `SELECT ${ENTRY_COLUMNS} FROM changelog_entry
           WHERE collection_id = ? AND seq > (SELECT seq FROM changelog_entry WHERE id = ?) ORDER BY seq DESC`,
        )
        .all(collectionId, id) as EntryRow[]
    ).map(toEntry);
  }
}

export class SqliteUndoRecords implements UndoRecords {
  public constructor(private readonly connection: Connection) {}

  public record(entryId: string, at: string): void {
    this.connection.prepare('INSERT INTO undo_record (entry_id, recorded_at) VALUES (?, ?)').run(entryId, at);
  }
}

/** Change notices go to the table of the storage layer, in the transaction of the command. */
export class SqliteChangeNotices implements ChangeNotices {
  public constructor(private readonly connection: Connection) {}

  public record(entity: string, entityId: string, action: string): void {
    recordChange(this.connection, { entity, entityId, action });
  }
}

/** One write transaction (`BEGIN IMMEDIATE`) per command. */
export class SqliteTransaction implements Transaction {
  public constructor(private readonly connection: Connection) {}

  public run<T>(work: () => T): T {
    return unitOfWork(this.connection, work);
  }
}

interface TrashRow {
  id: string;
  workspace_id: string;
  collection_id: string;
  name: string;
  deleted_at: string;
  deleted_by: string;
  states: string;
}

const TRASH_COLUMNS = 'id, workspace_id, collection_id, name, deleted_at, deleted_by, states';

const toTrash = (row: TrashRow): TrashItem => ({
  id: row.id,
  workspaceId: row.workspace_id,
  collectionId: row.collection_id,
  name: row.name,
  deletedAt: row.deleted_at,
  deletedBy: row.deleted_by,
  states: JSON.parse(row.states) as TrashItem['states'],
});

export class SqliteTrashRepository implements TrashRepository {
  public constructor(private readonly connection: Connection) {}

  public add(item: TrashItem): void {
    this.connection
      .prepare(`INSERT INTO trash_item (${TRASH_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(
        item.id,
        item.workspaceId,
        item.collectionId,
        item.name,
        item.deletedAt,
        item.deletedBy,
        JSON.stringify(item.states),
      );
  }

  public list(workspaceId: string): TrashItem[] {
    return (
      this.connection
        .prepare(`SELECT ${TRASH_COLUMNS} FROM trash_item WHERE workspace_id = ? ORDER BY deleted_at DESC, id`)
        .all(workspaceId) as TrashRow[]
    ).map(toTrash);
  }

  public find(id: string): TrashItem | undefined {
    const row = this.connection.prepare(`SELECT ${TRASH_COLUMNS} FROM trash_item WHERE id = ?`).get(id) as
      TrashRow | undefined;
    return row === undefined ? undefined : toTrash(row);
  }

  public remove(id: string): void {
    this.connection.prepare('DELETE FROM trash_item WHERE id = ?').run(id);
  }

  public all(): TrashItem[] {
    return (
      this.connection.prepare(`SELECT ${TRASH_COLUMNS} FROM trash_item ORDER BY deleted_at`).all() as TrashRow[]
    ).map(toTrash);
  }
}
