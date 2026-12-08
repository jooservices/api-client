import { decryptField, encryptField } from '@api-client/crypto';
import type { Connection } from '@api-client/storage';
import type { AuthStore } from '../application/index.js';
import type { AuthConfig } from '../domain/index.js';

interface Row {
  type: string;
  fields: string;
  workspace_id: string;
}

/** The column that holds the encrypted fields; the guest session registers it to be encrypted again on save. */
export const AUTH_ENCRYPTED_COLUMN = {
  table: 'auth_config',
  column: 'fields',
  guestRowsSql: 'SELECT a.id FROM auth_config a JOIN workspace w ON w.id = a.workspace_id WHERE w.profile_id = ?',
} as const;

/** The data key of the profile that owns a workspace; it lives only in memory. */
export type WorkspaceKey = (workspaceId: string) => Uint8Array;

/**
 * The authorization of the elements of the tree in SQLite. The fields (token, password, keys) are encrypted as one
 * value with the data key of the profile; the type stays readable so that the tree can show it.
 */
export class SqliteAuthStore implements AuthStore {
  public constructor(
    private readonly connection: Connection,
    private readonly keyOf: WorkspaceKey,
  ) {}

  public find(ownerId: string): AuthConfig | undefined {
    const row = this.connection
      .prepare('SELECT type, fields, workspace_id FROM auth_config WHERE id = ?')
      .get(ownerId) as Row | undefined;
    if (row === undefined) return undefined;
    const plain = decryptField(this.keyOf(row.workspace_id), row.fields, where(ownerId));
    return { type: row.type, fields: JSON.parse(plain) as Record<string, string> };
  }

  public save(ownerId: string, workspaceId: string, config: AuthConfig): void {
    const fields = encryptField(this.keyOf(workspaceId), JSON.stringify(config.fields), where(ownerId));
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
}

/** The location that is authenticated with the ciphertext, so that a row cannot be copied onto another element. */
const where = (ownerId: string): { table: string; column: string; rowId: string } => ({
  table: 'auth_config',
  column: 'fields',
  rowId: ownerId,
});
