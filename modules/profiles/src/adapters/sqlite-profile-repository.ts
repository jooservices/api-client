import type { Connection } from '@api-client/storage';
import type { ProfileRepository } from '../application/index.js';
import type { Profile } from '../domain/index.js';

interface Row {
  id: string;
  name: string;
  created_at: string;
}

const toProfile = (row: Row): Profile => ({ id: row.id, name: row.name, isTemporary: true, createdAt: row.created_at });

/** Profiles in SQLite. Deleting a temporary profile cascades and truncates the WAL so no content stays on disk. */
export class SqliteProfileRepository implements ProfileRepository {
  public constructor(private readonly connection: Connection) {}

  public createTemporary(profile: Profile): void {
    this.connection
      .prepare('INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, ?, 1, ?)')
      .run(profile.id, profile.name, profile.createdAt);
  }

  public deleteTemporary(id: string): void {
    this.connection.prepare('DELETE FROM profile WHERE id = ? AND is_temporary = 1').run(id);
    this.connection.pragma('wal_checkpoint(TRUNCATE)');
  }

  public findTemporaryBefore(instant: string): Profile[] {
    return (
      this.connection
        .prepare(
          'SELECT id, name, created_at FROM profile WHERE is_temporary = 1 AND created_at < ? ORDER BY created_at, id',
        )
        .all(instant) as Row[]
    ).map(toProfile);
  }
}
