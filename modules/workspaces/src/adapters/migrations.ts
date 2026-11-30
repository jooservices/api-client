import type { Migration } from '@api-client/storage';

/** Module migrations take versions 200 to 299; the profile table comes from the profiles module (100 to 199). */
export const workspaceMigrations: readonly Migration[] = [
  {
    version: 200,
    name: 'workspace',
    sql: `CREATE TABLE workspace (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  template TEXT NOT NULL,
  favourite INTEGER NOT NULL CHECK (favourite IN (0, 1)),
  tags TEXT NOT NULL,
  default_environment TEXT,
  theme_color TEXT,
  created_at TEXT NOT NULL,
  last_opened_at TEXT NOT NULL
);
CREATE UNIQUE INDEX workspace_profile_name ON workspace (profile_id, name COLLATE NOCASE);
CREATE TABLE workspace_document (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  pinned INTEGER NOT NULL CHECK (pinned IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX workspace_document_workspace ON workspace_document (workspace_id, created_at);
CREATE TABLE workspace_element (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX workspace_element_workspace ON workspace_element (workspace_id, created_at);
CREATE TABLE workspace_activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  at TEXT NOT NULL
);
CREATE INDEX workspace_activity_workspace ON workspace_activity (workspace_id, id);`,
  },
  {
    version: 201,
    name: 'collection_node',
    sql: `CREATE TABLE collection_node (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES collection_node (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('collection', 'folder', 'request')),
  name TEXT NOT NULL,
  position INTEGER NOT NULL,
  description TEXT NOT NULL,
  tags TEXT NOT NULL,
  status TEXT NOT NULL,
  method TEXT,
  protocol TEXT,
  created_at TEXT NOT NULL,
  modified_at TEXT NOT NULL
);
CREATE INDEX collection_node_level ON collection_node (workspace_id, parent_id, position);`,
  },
  {
    version: 202,
    name: 'request_content',
    sql: `CREATE TABLE request_content (
  node_id TEXT PRIMARY KEY REFERENCES collection_node (id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by TEXT NOT NULL
);`,
  },
  {
    version: 203,
    name: 'request_example',
    sql: `CREATE TABLE request_example (
  id TEXT PRIMARY KEY,
  node_id TEXT NOT NULL REFERENCES collection_node (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  request TEXT NOT NULL,
  status INTEGER NOT NULL CHECK (status BETWEEN 100 AND 599),
  status_text TEXT NOT NULL,
  headers TEXT NOT NULL,
  body TEXT NOT NULL,
  body_format TEXT NOT NULL CHECK (body_format IN ('json', 'xml', 'html', 'text', 'raw')),
  created_at TEXT NOT NULL,
  modified_at TEXT NOT NULL
);
CREATE INDEX request_example_node ON request_example (node_id, created_at, id);`,
  },
  {
    version: 204,
    name: 'changelog',
    sql: `CREATE TABLE changelog_entry (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  collection_id TEXT NOT NULL,
  at TEXT NOT NULL,
  profile_name TEXT NOT NULL,
  summary TEXT NOT NULL,
  reverted_to TEXT,
  changes TEXT NOT NULL
);
CREATE INDEX changelog_entry_collection ON changelog_entry (collection_id, seq);
CREATE TABLE undo_record (
  entry_id TEXT PRIMARY KEY REFERENCES changelog_entry (id) ON DELETE CASCADE,
  recorded_at TEXT NOT NULL
);`,
  },
  {
    version: 205,
    name: 'trash',
    sql: `CREATE TABLE trash_item (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  collection_id TEXT NOT NULL,
  name TEXT NOT NULL,
  deleted_at TEXT NOT NULL,
  deleted_by TEXT NOT NULL,
  states TEXT NOT NULL
);
CREATE INDEX trash_item_workspace ON trash_item (workspace_id, deleted_at);`,
  },
  {
    version: 206,
    name: 'collection_node_recent',
    sql: 'CREATE INDEX collection_node_recent ON collection_node (modified_at, id);',
  },
  {
    version: 207,
    name: 'scope_variable',
    sql: `CREATE TABLE scope_variable (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  scope TEXT NOT NULL CHECK (scope IN ('global', 'collection')),
  owner_id TEXT NOT NULL,
  variables TEXT NOT NULL
);
CREATE INDEX scope_variable_owner ON scope_variable (workspace_id, scope, owner_id);`,
  },
  {
    version: 208,
    name: 'environment',
    sql: `CREATE TABLE environment (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  color TEXT NOT NULL,
  variables TEXT NOT NULL,
  position INTEGER NOT NULL
);
CREATE INDEX environment_workspace ON environment (workspace_id, position);
CREATE TABLE environment_pin (
  collection_id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspace (id) ON DELETE CASCADE,
  environment_id TEXT NOT NULL REFERENCES environment (id) ON DELETE CASCADE,
  is_default INTEGER NOT NULL CHECK (is_default IN (0, 1))
);
CREATE INDEX environment_pin_environment ON environment_pin (environment_id);`,
  },
  {
    version: 209,
    name: 'environment_protected',
    sql: 'ALTER TABLE environment ADD COLUMN protected INTEGER NOT NULL DEFAULT 0 CHECK (protected IN (0, 1));',
  },
];
