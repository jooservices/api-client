import type { Migration } from '@api-client/storage';

/** Module migrations take versions 100 to 199 (platform 1 to 99). */
export const profileMigrations: readonly Migration[] = [
  {
    version: 100,
    name: 'profile',
    sql: `CREATE TABLE profile (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  is_temporary INTEGER NOT NULL CHECK (is_temporary IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX profile_temporary_created ON profile (is_temporary, created_at);
CREATE TABLE profile_key (
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('password', 'recovery', 'device')),
  kdf_params TEXT NOT NULL,
  wrapped_key TEXT NOT NULL,
  PRIMARY KEY (profile_id, kind)
);`,
  },
  {
    version: 101,
    name: 'profile_credentials',
    sql: `ALTER TABLE profile ADD COLUMN username TEXT;
ALTER TABLE profile ADD COLUMN avatar TEXT;
ALTER TABLE profile ADD COLUMN password_hash TEXT;
ALTER TABLE profile ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1));
ALTER TABLE profile ADD COLUMN stay_signed_in INTEGER NOT NULL DEFAULT 0 CHECK (stay_signed_in IN (0, 1));
CREATE UNIQUE INDEX profile_username ON profile (username) WHERE username IS NOT NULL;`,
  },
  {
    version: 102,
    name: 'profile_sign_in',
    sql: `ALTER TABLE profile ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE profile ADD COLUMN locked_until TEXT;
ALTER TABLE profile ADD COLUMN last_signed_in_at TEXT;
ALTER TABLE profile ADD COLUMN auto_lock_minutes INTEGER CHECK (auto_lock_minutes IS NULL OR auto_lock_minutes > 0);
ALTER TABLE profile ADD COLUMN layout TEXT;`,
  },
  {
    version: 103,
    name: 'profile_manage',
    sql: `ALTER TABLE profile ADD COLUMN about TEXT;
CREATE TABLE profile_session (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('window', 'cli')),
  label TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE INDEX profile_session_active ON profile_session (profile_id) WHERE ended_at IS NULL;`,
  },
];
