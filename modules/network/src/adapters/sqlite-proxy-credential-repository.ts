import { decryptField, encryptField } from '@api-client/crypto';
import type { Connection } from '@api-client/storage';
import type { IdGenerator, ProxyCredentialRepository } from '../application/index.js';
import type { ProfileKey } from './sqlite-certificate-repository.js';

/** The column that holds the encrypted passwords; the guest session registers it to be encrypted again on save. */
export const PROXY_ENCRYPTED_COLUMN = {
  table: 'proxy_credential',
  column: 'password',
  guestRowsSql: 'SELECT id FROM proxy_credential WHERE profile_id = ?',
} as const;

/** The location that is authenticated with the ciphertext, so a password cannot be copied onto another row. */
const where = (id: string): { table: string; column: string; rowId: string } => ({
  table: PROXY_ENCRYPTED_COLUMN.table,
  column: PROXY_ENCRYPTED_COLUMN.column,
  rowId: id,
});

interface Row {
  id: string;
  password: string;
}

/**
 * The proxy password of each profile in SQLite, one row per profile and every query scoped to it. The password is
 * encrypted with the data key of the profile (BR GR-13) and is never written in clear.
 */
export class SqliteProxyCredentialRepository implements ProxyCredentialRepository {
  public constructor(
    private readonly connection: Connection,
    private readonly keyOf: ProfileKey,
    private readonly ids: IdGenerator,
  ) {}

  public get(profileId: string): string | undefined {
    const row = this.row(profileId);
    return row === undefined ? undefined : decryptField(this.keyOf(profileId), row.password, where(row.id));
  }

  public set(profileId: string, password: string): void {
    const id = this.row(profileId)?.id ?? this.ids.next();
    const sealed = encryptField(this.keyOf(profileId), password, where(id));
    this.connection
      .prepare(
        `INSERT INTO proxy_credential (id, profile_id, password) VALUES (?, ?, ?)
         ON CONFLICT (profile_id) DO UPDATE SET password = excluded.password`,
      )
      .run(id, profileId, sealed);
  }

  public clear(profileId: string): boolean {
    return this.connection.prepare('DELETE FROM proxy_credential WHERE profile_id = ?').run(profileId).changes > 0;
  }

  private row(profileId: string): Row | undefined {
    return this.connection.prepare('SELECT id, password FROM proxy_credential WHERE profile_id = ?').get(profileId) as
      Row | undefined;
  }
}
