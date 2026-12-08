import { decryptField, encryptField } from '@api-client/crypto';
import type { Connection } from '@api-client/storage';
import type { AuthStore } from '../application/index.js';
import type { AuthConfig } from '../domain/index.js';

interface Row {
  type: string;
  fields: string;
}

/** The column that holds the encrypted fields; the guest session registers it to be encrypted again on save. */
export const AUTH_ENCRYPTED_COLUMN = {
  table: 'auth_config',
  column: 'fields',
  guestRowsSql: 'SELECT a.id FROM auth_config a JOIN workspace w ON w.id = a.workspace_id WHERE w.profile_id = ?',
} as const;

/**
 * The authorization of the elements of the tree in SQLite. The fields (token, password, keys) are encrypted as one
 * value with the data key of the profile; the type stays readable so that the tree can show it.
 */
export class SqliteAuthStore implements AuthStore {
  public constructor(
    private readonly connection: Connection,
    /** The data key of the signed-in profile or the guest session; it lives only in memory. */
    private readonly key: () => Uint8Array,
  ) {}

  public find(ownerId: string): AuthConfig | undefined {
    const row = this.connection.prepare('SELECT type, fields FROM auth_config WHERE id = ?').get(ownerId) as
      | Row
      | undefined;
    if (row === undefined) return undefined;
    const plain = decryptField(this.key(), row.fields, this.where(ownerId));
    return { type: row.type, fields: JSON.parse(plain) as Record<string, string> };
  }

  public save(ownerId: string, workspaceId: string, config: AuthConfig): void {
    const fields = encryptField(this.key(), JSON.stringify(config.fields), this.where(ownerId));
    this.connection
      .prepare(
        `INSERT INTO auth_config (id, workspace_id, type, fields) VALUES (?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET workspace_id = excluded.workspace_id, type = excluded.type, fields = excluded.fields`,
      )
      .run(ownerId, workspaceId, config.type, fields);
  }

  public remove(ownerId: string): void {
    this.connection.prepare('DELETE FROM auth_config WHERE id = ?').run(ownerId);
  }

  private where(ownerId: string): { table: string; column: string; rowId: string } {
    return { table: 'auth_config', column: 'fields', rowId: ownerId };
  }
}
