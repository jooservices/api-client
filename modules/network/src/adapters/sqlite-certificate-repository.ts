import { decryptField, encryptField } from '@api-client/crypto';
import type { Connection } from '@api-client/storage';
import type { CertificateRepository } from '../application/index.js';
import type { ClientCertificateSecret } from '../domain/index.js';

interface Row {
  id: string;
  host: string;
  port: number | null;
  crt_path: string | null;
  key_path: string | null;
  pfx_path: string | null;
  passphrase: string | null;
}

/** The data key of the profile; it lives only in memory, so a profile whose session is closed cannot be read. */
export type ProfileKey = (profileId: string) => Uint8Array;

/** The column that holds the encrypted passphrases; the guest session registers it to be encrypted again on save. */
export const CERTIFICATE_ENCRYPTED_COLUMN = {
  table: 'client_certificate',
  column: 'passphrase',
  guestRowsSql: 'SELECT id FROM client_certificate WHERE profile_id = ? AND passphrase IS NOT NULL',
} as const;

/** The location that is authenticated with the ciphertext, so a passphrase cannot be copied onto another certificate. */
const where = (id: string): { table: string; column: string; rowId: string } => ({
  table: CERTIFICATE_ENCRYPTED_COLUMN.table,
  column: CERTIFICATE_ENCRYPTED_COLUMN.column,
  rowId: id,
});

/**
 * Client certificates in SQLite, every query scoped to a profile. The files stay where they are (only their paths are
 * kept); the passphrase is encrypted with the data key of the profile (BR GR-13) and is never written in clear.
 */
export class SqliteCertificateRepository implements CertificateRepository {
  public constructor(
    private readonly connection: Connection,
    private readonly keyOf: ProfileKey,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public list(profileId: string): ClientCertificateSecret[] {
    const rows = this.connection
      .prepare(
        `SELECT id, host, port, crt_path, key_path, pfx_path, passphrase FROM client_certificate
         WHERE profile_id = ? ORDER BY created_at, rowid`,
      )
      .all(profileId) as Row[];
    return rows.map((row) => this.toSecret(profileId, row));
  }

  public insert(profileId: string, entry: ClientCertificateSecret): void {
    const { certificate } = entry;
    this.connection
      .prepare(
        `INSERT INTO client_certificate (id, profile_id, host, port, crt_path, key_path, pfx_path, passphrase, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        certificate.id,
        profileId,
        certificate.host,
        certificate.port ?? null,
        certificate.crtPath ?? null,
        certificate.keyPath ?? null,
        certificate.pfxPath ?? null,
        this.seal(profileId, entry),
        this.now().toISOString(),
      );
  }

  public update(profileId: string, entry: ClientCertificateSecret): boolean {
    const { certificate } = entry;
    return (
      this.connection
        .prepare(
          `UPDATE client_certificate SET host = ?, port = ?, crt_path = ?, key_path = ?, pfx_path = ?, passphrase = ?
           WHERE id = ? AND profile_id = ?`,
        )
        .run(
          certificate.host,
          certificate.port ?? null,
          certificate.crtPath ?? null,
          certificate.keyPath ?? null,
          certificate.pfxPath ?? null,
          this.seal(profileId, entry),
          certificate.id,
          profileId,
        ).changes > 0
    );
  }

  public remove(profileId: string, id: string): boolean {
    return (
      this.connection.prepare('DELETE FROM client_certificate WHERE id = ? AND profile_id = ?').run(id, profileId)
        .changes > 0
    );
  }

  private seal(profileId: string, entry: ClientCertificateSecret): string | null {
    return entry.passphrase === undefined
      ? null
      : encryptField(this.keyOf(profileId), entry.passphrase, where(entry.certificate.id));
  }

  private toSecret(profileId: string, row: Row): ClientCertificateSecret {
    const passphrase =
      row.passphrase === null ? undefined : decryptField(this.keyOf(profileId), row.passphrase, where(row.id));
    return {
      certificate: {
        id: row.id,
        host: row.host,
        ...(row.port === null ? {} : { port: row.port }),
        ...(row.crt_path === null ? {} : { crtPath: row.crt_path }),
        ...(row.key_path === null ? {} : { keyPath: row.key_path }),
        ...(row.pfx_path === null ? {} : { pfxPath: row.pfx_path }),
        hasPassphrase: passphrase !== undefined,
      },
      ...(passphrase === undefined ? {} : { passphrase }),
    };
  }
}
