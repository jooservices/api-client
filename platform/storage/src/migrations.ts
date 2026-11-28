import type { Migration } from './migrate.js';

/** Platform migrations. Module migrations are added to the list by the composition root. */
export const platformMigrations: readonly Migration[] = [
  {
    version: 1,
    name: 'change_notice',
    sql: `CREATE TABLE change_notice (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL
);`,
  },
];
