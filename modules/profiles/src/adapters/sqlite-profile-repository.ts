import { unitOfWork, type Connection } from '@api-client/storage';
import type { Credential, ProfileRepository, ProfileUpdate, StoredProfile, StoredWrap } from '../application/index.js';
import type { Profile } from '../domain/index.js';

interface SignInRow extends PermanentRow {
  password_hash: string;
  failed_attempts: number;
  locked_until: string | null;
  stay_signed_in: number;
  auto_lock_minutes: number | null;
  layout: string | null;
}

interface WrapRow {
  kind: StoredWrap['kind'];
  kdf_params: string;
  wrapped_key: string;
}

/** `profile_key` also holds the keychain protected key; its parameters only name the protection. */
const DEVICE_PARAMS = '{"protection":"os-keychain"}';

interface TemporaryRow {
  id: string;
  name: string;
  created_at: string;
}

interface PermanentRow extends TemporaryRow {
  username: string;
  avatar: string | null;
  about: string | null;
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
  about: row.about ?? undefined,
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
    this.scrub();
  }

  public scrub(): void {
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

  public usernameExists(normalized: string, exceptId?: string): boolean {
    return (
      this.connection
        .prepare('SELECT 1 FROM profile WHERE username = ? AND id <> ?')
        .get(normalized, exceptId ?? '') !== undefined
    );
  }

  public listPermanent(): Profile[] {
    return (
      this.connection
        .prepare(
          `SELECT id, name, created_at, username, avatar, about, is_default FROM profile
           WHERE is_temporary = 0 ORDER BY is_default DESC, created_at, id`,
        )
        .all() as PermanentRow[]
    ).map(toPermanent);
  }

  public findPermanent(id: string): StoredProfile | undefined {
    const row = this.connection
      .prepare(
        `SELECT id, name, created_at, username, avatar, about, is_default, password_hash, failed_attempts, locked_until,
                stay_signed_in, auto_lock_minutes, layout
         FROM profile WHERE id = ? AND is_temporary = 0`,
      )
      .get(id) as SignInRow | undefined;
    if (row === undefined) return undefined;
    const wraps = this.connection
      .prepare("SELECT kind, kdf_params, wrapped_key FROM profile_key WHERE profile_id = ? AND kind <> 'device'")
      .all(id) as WrapRow[];
    return {
      profile: toPermanent(row),
      passwordHash: row.password_hash,
      wraps: wraps.map((wrap) => ({ kind: wrap.kind, kdfParams: wrap.kdf_params, wrappedKey: wrap.wrapped_key })),
      failedAttempts: row.failed_attempts,
      lockedUntil: row.locked_until ?? undefined,
      staySignedIn: row.stay_signed_in === 1,
      autoLockMinutes: row.auto_lock_minutes ?? undefined,
      layout: row.layout ?? undefined,
    };
  }

  public recordFailure(id: string, failedAttempts: number, lockedUntil: string | undefined): void {
    this.connection
      .prepare('UPDATE profile SET failed_attempts = ?, locked_until = ? WHERE id = ?')
      .run(failedAttempts, lockedUntil ?? null, id);
  }

  public recordSignIn(id: string, now: Date): void {
    this.connection
      .prepare('UPDATE profile SET failed_attempts = 0, locked_until = NULL, last_signed_in_at = ? WHERE id = ?')
      .run(now.toISOString(), id);
  }

  public replacePassword(id: string, passwordHash: string, wrap: StoredWrap): void {
    unitOfWork(this.connection, () => {
      this.connection
        .prepare('UPDATE profile SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?')
        .run(passwordHash, id);
      this.connection
        .prepare("UPDATE profile_key SET kdf_params = ?, wrapped_key = ? WHERE profile_id = ? AND kind = 'password'")
        .run(wrap.kdfParams, wrap.wrappedKey, id);
    });
  }

  public update(id: string, edit: ProfileUpdate): void {
    this.connection
      .prepare('UPDATE profile SET name = ?, username = ?, avatar = ?, about = ? WHERE id = ? AND is_temporary = 0')
      .run(edit.displayName, edit.username, edit.avatar ?? null, edit.about === '' ? null : edit.about, id);
  }

  public replaceRecoveryWrap(id: string, wrap: StoredWrap): void {
    this.connection
      .prepare("UPDATE profile_key SET kdf_params = ?, wrapped_key = ? WHERE profile_id = ? AND kind = 'recovery'")
      .run(wrap.kdfParams, wrap.wrappedKey, id);
  }

  public deletePermanent(id: string): void {
    this.connection.prepare('DELETE FROM profile WHERE id = ? AND is_temporary = 0').run(id);
    this.scrub();
  }

  public setStaySignedIn(id: string, enabled: boolean, deviceWrap: string | undefined): void {
    unitOfWork(this.connection, () => {
      this.connection.prepare('UPDATE profile SET stay_signed_in = ? WHERE id = ?').run(enabled ? 1 : 0, id);
      this.setDeviceWrap(id, enabled ? deviceWrap : undefined);
    });
  }

  public setDeviceWrap(id: string, deviceWrap: string | undefined): void {
    if (deviceWrap === undefined) {
      this.connection.prepare("DELETE FROM profile_key WHERE profile_id = ? AND kind = 'device'").run(id);
      return;
    }
    this.connection
      .prepare(
        `INSERT INTO profile_key (profile_id, kind, kdf_params, wrapped_key) VALUES (?, 'device', ?, ?)
         ON CONFLICT (profile_id, kind) DO UPDATE SET wrapped_key = excluded.wrapped_key`,
      )
      .run(id, DEVICE_PARAMS, deviceWrap);
  }

  public findStaySignedIn(): { readonly profile: Profile; readonly deviceWrap: string } | undefined {
    const row = this.connection
      .prepare(
        `SELECT p.id, p.name, p.created_at, p.username, p.avatar, p.about, p.is_default, k.wrapped_key AS device
         FROM profile p JOIN profile_key k ON k.profile_id = p.id AND k.kind = 'device'
         WHERE p.is_temporary = 0 AND p.stay_signed_in = 1
         ORDER BY p.last_signed_in_at DESC, p.id LIMIT 1`,
      )
      .get() as (PermanentRow & { device: string }) | undefined;
    return row === undefined ? undefined : { profile: toPermanent(row), deviceWrap: row.device };
  }

  public setAutoLock(id: string, minutes: number | undefined): void {
    this.connection.prepare('UPDATE profile SET auto_lock_minutes = ? WHERE id = ?').run(minutes ?? null, id);
  }

  public saveLayout(id: string, layout: string): void {
    this.connection.prepare('UPDATE profile SET layout = ? WHERE id = ?').run(layout, id);
  }
}
