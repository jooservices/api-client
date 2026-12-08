import type { Connection } from '@api-client/storage';
import type { EmbeddedFile, EmbeddedFileRepository } from '../application/index.js';

interface Row {
  id: string;
  name: string;
  size: number;
  created_at: string;
}

const summary = (row: Row): EmbeddedFile => ({ id: row.id, name: row.name, size: row.size, createdAt: row.created_at });

/** Embedded files in SQLite; every query is scoped to a profile. */
export class SqliteEmbeddedFileRepository implements EmbeddedFileRepository {
  public constructor(private readonly connection: Connection) {}

  public list(profileId: string): EmbeddedFile[] {
    return (
      this.connection
        .prepare('SELECT id, name, size, created_at FROM embedded_file WHERE profile_id = ? ORDER BY created_at, name')
        .all(profileId) as Row[]
    ).map(summary);
  }

  public add(profileId: string, file: EmbeddedFile, content: Uint8Array): void {
    this.connection
      .prepare('INSERT INTO embedded_file (id, profile_id, name, size, created_at, content) VALUES (?, ?, ?, ?, ?, ?)')
      .run(file.id, profileId, file.name, file.size, file.createdAt, content);
  }

  public rename(profileId: string, id: string, name: string): boolean {
    return (
      this.connection
        .prepare('UPDATE embedded_file SET name = ? WHERE id = ? AND profile_id = ?')
        .run(name, id, profileId).changes > 0
    );
  }

  public remove(profileId: string, id: string): boolean {
    return (
      this.connection.prepare('DELETE FROM embedded_file WHERE id = ? AND profile_id = ?').run(id, profileId).changes >
      0
    );
  }

  public content(profileId: string, id: string): Uint8Array | undefined {
    const row = this.connection
      .prepare('SELECT content FROM embedded_file WHERE id = ? AND profile_id = ?')
      .get(id, profileId) as { content: Uint8Array } | undefined;
    return row === undefined ? undefined : new Uint8Array(row.content);
  }

  public name(profileId: string, id: string): string | undefined {
    return (
      this.connection.prepare('SELECT name FROM embedded_file WHERE id = ? AND profile_id = ?').get(id, profileId) as
        { name: string } | undefined
    )?.name;
  }
}
