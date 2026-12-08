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
  {
    version: 301,
    name: 'history',
    sql: `CREATE TABLE history_entry (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  workspace_id TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  protocol TEXT NOT NULL,
  method TEXT NOT NULL,
  url TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('completed', 'failed', 'cancelled')),
  status_code INTEGER,
  total_ms INTEGER,
  error_message TEXT,
  request_json TEXT NOT NULL,
  response_json TEXT,
  body BLOB
);
CREATE INDEX history_entry_scope ON history_entry (profile_id, workspace_id, sent_at DESC);
CREATE TABLE history_setting (
  profile_id TEXT PRIMARY KEY REFERENCES profile (id) ON DELETE CASCADE,
  save_responses INTEGER NOT NULL CHECK (save_responses IN (0, 1)),
  max_entries INTEGER NOT NULL,
  max_age_days INTEGER NOT NULL
);`,
  },
  {
    version: 302,
    name: 'embedded_file',
    sql: `CREATE TABLE embedded_file (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  content BLOB NOT NULL
);
CREATE INDEX embedded_file_profile ON embedded_file (profile_id, created_at DESC);`,
  },
];
