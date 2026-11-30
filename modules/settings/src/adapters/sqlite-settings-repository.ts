import type { Connection } from '@api-client/storage';
import type { SettingsRepository } from '../application/index.js';

/** Settings in SQLite; every query is scoped to a profile, so a guest's settings go with the session. */
export class SqliteSettingsRepository implements SettingsRepository {
  public constructor(private readonly connection: Connection) {}

  public load(profileId: string): { readonly key: string; readonly value: string }[] {
    return this.connection.prepare('SELECT key, value FROM app_setting WHERE profile_id = ?').all(profileId) as {
      key: string;
      value: string;
    }[];
  }

  public save(profileId: string, key: string, value: string): void {
    this.connection
      .prepare(
        'INSERT INTO app_setting (profile_id, key, value) VALUES (?, ?, ?) ON CONFLICT (profile_id, key) DO UPDATE SET value = excluded.value',
      )
      .run(profileId, key, value);
  }

  public remove(profileId: string, keys: readonly string[]): void {
    const statement = this.connection.prepare('DELETE FROM app_setting WHERE profile_id = ? AND key = ?');
    for (const key of keys) statement.run(profileId, key);
  }
}
