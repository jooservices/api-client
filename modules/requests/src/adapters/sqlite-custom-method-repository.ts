import type { Connection } from '@api-client/storage';
import type { CustomMethodRepository } from '../application/index.js';

/** Custom methods in SQLite; every query is scoped to a profile. */
export class SqliteCustomMethodRepository implements CustomMethodRepository {
  public constructor(
    private readonly connection: Connection,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public list(profileId: string): string[] {
    return (
      this.connection
        .prepare('SELECT name FROM custom_method WHERE profile_id = ? ORDER BY created_at, name')
        .all(profileId) as { name: string }[]
    ).map((row) => row.name);
  }

  public add(profileId: string, method: string): void {
    this.connection
      .prepare('INSERT OR IGNORE INTO custom_method (profile_id, name, created_at) VALUES (?, ?, ?)')
      .run(profileId, method, this.now().toISOString());
  }
}
