import type { Connection } from '@api-client/storage';
import type { HeaderPresetRepository } from '../application/index.js';
import type { HeaderPreset, PresetHeader } from '../domain/index.js';

interface Row {
  id: string;
  name: string;
  headers: string;
}

const toPreset = (row: Row): HeaderPreset => ({
  id: row.id,
  name: row.name,
  headers: JSON.parse(row.headers) as PresetHeader[],
});

/** Header presets in SQLite; every query is scoped to a profile, so a guest's presets go with the session. */
export class SqliteHeaderPresetRepository implements HeaderPresetRepository {
  public constructor(
    private readonly connection: Connection,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public list(profileId: string): HeaderPreset[] {
    return (
      this.connection
        .prepare('SELECT id, name, headers FROM header_preset WHERE profile_id = ? ORDER BY created_at, rowid')
        .all(profileId) as Row[]
    ).map(toPreset);
  }

  public insert(profileId: string, preset: HeaderPreset): void {
    this.connection
      .prepare('INSERT INTO header_preset (id, profile_id, name, headers, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(preset.id, profileId, preset.name, JSON.stringify(preset.headers), this.now().toISOString());
  }

  public update(profileId: string, preset: HeaderPreset): boolean {
    return (
      this.connection
        .prepare('UPDATE header_preset SET name = ?, headers = ? WHERE id = ? AND profile_id = ?')
        .run(preset.name, JSON.stringify(preset.headers), preset.id, profileId).changes > 0
    );
  }

  public remove(profileId: string, id: string): boolean {
    return (
      this.connection.prepare('DELETE FROM header_preset WHERE id = ? AND profile_id = ?').run(id, profileId).changes >
      0
    );
  }
}
