import { unitOfWork, type Connection } from '@api-client/storage';
import type { Credential, ProfileRepository } from '../application/index.js';
import type { Profile } from '../domain/index.js';

interface TemporaryRow {
  id: string;
  name: string;
  created_at: string;
}

interface PermanentRow extends TemporaryRow {
  username: string;
  avatar: string | null;
  is_default: number;
}

const toTemporary = (row: TemporaryRow): Profile => ({
  id: row.id,
  name: row.name,
  isTemporary: true,
  createdAt: row.created_at,
});

const toPermanent = (row: PermanentRow): Profile => ({
  id: row.id,
  name: row.name,
  isTemporary: false,
  createdAt: row.created_at,
  username: row.username,
  avatar: row.avatar ?? undefined,
  isDefault: row.is_default === 1,
});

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
        .all(instant) as TemporaryRow[]
    ).map(toTemporary);
  }

  public createPermanent(profile: Profile, credential: Credential): void {
    unitOfWork(this.connection, () => {
      this.connection
        .prepare(
          `INSERT INTO profile (id, name, is_temporary, created_at, username, avatar, password_hash, is_default, stay_signed_in)
           VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          profile.id,
          profile.name,
          profile.createdAt,
          profile.username,
          profile.avatar ?? null,
          credential.passwordHash,
          profile.isDefault === true ? 1 : 0,
          credential.staySignedIn ? 1 : 0,
        );
      const insert = this.connection.prepare(
        'INSERT INTO profile_key (profile_id, kind, kdf_params, wrapped_key) VALUES (?, ?, ?, ?)',
      );
      for (const wrap of credential.wraps) insert.run(profile.id, wrap.kind, wrap.kdfParams, wrap.wrappedKey);
    });
  }

  public usernameExists(normalized: string): boolean {
    return this.connection.prepare('SELECT 1 FROM profile WHERE username = ?').get(normalized) !== undefined;
  }

  public listPermanent(): Profile[] {
    return (
      this.connection
        .prepare(
          `SELECT id, name, created_at, username, avatar, is_default FROM profile
           WHERE is_temporary = 0 ORDER BY is_default DESC, created_at, id`,
        )
        .all() as PermanentRow[]
    ).map(toPermanent);
  }
}
