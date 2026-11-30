import type { Migration } from '@api-client/storage';

/** Module migrations of settings take versions 600 to 699. */
export const settingsMigrations: readonly Migration[] = [
  {
    version: 600,
    name: 'app_setting',
    sql: `CREATE TABLE app_setting (
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (profile_id, key)
);`,
  },
];
