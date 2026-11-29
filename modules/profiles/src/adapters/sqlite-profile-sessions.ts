import type { Connection } from '@api-client/storage';
import type { ActiveSession, IdGenerator, ProfileSessions } from '../application/index.js';

interface Row {
  id: string;
  profile_id: string;
  kind: ActiveSession['kind'];
  label: string;
  started_at: string;
}

/** The sessions of the profiles in SQLite; command-line logins of other processes write the same table. */
export class SqliteProfileSessions implements ProfileSessions {
  public constructor(
    private readonly connection: Connection,
    private readonly ids: IdGenerator,
  ) {}

  public begin(profileId: string, kind: ActiveSession['kind'], label: string, now: Date): string {
    const id = this.ids.next();
    this.connection
      .prepare('INSERT INTO profile_session (id, profile_id, kind, label, started_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, profileId, kind, label, now.toISOString());
    return id;
  }

  public end(id: string, now: Date): void {
    this.connection
      .prepare('UPDATE profile_session SET ended_at = ? WHERE id = ? AND ended_at IS NULL')
      .run(now.toISOString(), id);
  }

  public active(profileId: string): ActiveSession[] {
    return (
      this.connection
        .prepare(
          `SELECT id, profile_id, kind, label, started_at FROM profile_session
           WHERE profile_id = ? AND ended_at IS NULL ORDER BY started_at, id`,
        )
        .all(profileId) as Row[]
    ).map((row) => ({
      id: row.id,
      profileId: row.profile_id,
      kind: row.kind,
      label: row.label,
      startedAt: row.started_at,
    }));
  }

  public endWindowsBefore(instant: Date, now: Date): void {
    this.connection
      .prepare("UPDATE profile_session SET ended_at = ? WHERE kind = 'window' AND ended_at IS NULL AND started_at < ?")
      .run(now.toISOString(), instant.toISOString());
  }
}
