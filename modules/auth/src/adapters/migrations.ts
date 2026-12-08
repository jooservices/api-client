import type { Migration } from '@api-client/storage';

/** Module migrations of auth take versions 800 to 899. */
export const authMigrations: readonly Migration[] = [
  {
    version: 800,
    name: 'auth_config',
    // `id` is the id of the request, folder or collection that owns the configuration. There is no foreign key to the
    // tree on purpose: deleting an element and undoing the delete must bring its authorization back.
    sql: `CREATE TABLE auth_config (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  fields TEXT NOT NULL
);
CREATE INDEX auth_config_workspace ON auth_config (workspace_id);`,
  },
];
