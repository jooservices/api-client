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
  {
    version: 401,
    name: 'cookie_jar',
    sql: `CREATE TABLE cookie (
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  scope TEXT NOT NULL,
  domain TEXT NOT NULL,
  path TEXT NOT NULL,
  name TEXT NOT NULL,
  value TEXT NOT NULL,
  host_only INTEGER NOT NULL,
  expires TEXT NOT NULL,
  http_only INTEGER NOT NULL,
  secure INTEGER NOT NULL,
  same_site TEXT NOT NULL,
  PRIMARY KEY (profile_id, scope, domain, path, name)
);
CREATE TABLE cookie_allowed_domain (
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  PRIMARY KEY (profile_id, domain)
);`,
  },
  {
    version: 402,
    name: 'client_certificate',
    sql: `CREATE TABLE client_certificate (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  host TEXT NOT NULL,
  port INTEGER,
  crt_path TEXT,
  key_path TEXT,
  pfx_path TEXT,
  passphrase TEXT,
  created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX client_certificate_target ON client_certificate (profile_id, host, coalesce(port, 0));`,
  },
  {
    version: 403,
    name: 'proxy_credential',
    sql: `CREATE TABLE proxy_credential (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE,
  password TEXT NOT NULL
);
CREATE UNIQUE INDEX proxy_credential_profile ON proxy_credential (profile_id);`,
  },
];
