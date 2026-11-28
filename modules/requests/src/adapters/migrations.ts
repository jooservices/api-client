import type { Migration } from '@api-client/storage';

/** Module migrations of requests take versions 300 to 399. */
export const requestMigrations: readonly Migration[] = [
  {
    version: 300,
    name: 'custom_method',
    sql: `CREATE TABLE custom_method (
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, name)
);`,
  },
];
