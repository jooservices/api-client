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
];
