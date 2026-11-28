import type { Migration } from '@api-client/storage';

/** Module migrations of network take versions 400 to 499. */
export const networkMigrations: readonly Migration[] = [
  {
    version: 400,
    name: 'header_preset',
    sql: `CREATE TABLE header_preset (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  headers TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX header_preset_name ON header_preset (profile_id, lower(name));`,
  },
];
