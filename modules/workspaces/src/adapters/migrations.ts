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
];
