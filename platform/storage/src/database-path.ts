import { join } from 'node:path';

export interface PathEnvironment {
  readonly platform: 'darwin' | 'linux' | 'win32';
  readonly home: string;
  readonly env: Readonly<Record<string, string | undefined>>;
}

/** Node reports many platforms; the database location only distinguishes three. */
export function normalizePlatform(platform: NodeJS.Platform): PathEnvironment['platform'] {
  return platform === 'darwin' || platform === 'win32' ? platform : 'linux';
}

/** Where the single database file lives by default; `--db` or APICLIENT_DB override it. */
export function defaultDatabasePath(where: PathEnvironment): string {
  const override = where.env['APICLIENT_DB'];
  if (override !== undefined && override !== '') return override;
  switch (where.platform) {
    case 'darwin':
      return join(where.home, 'Library', 'Application Support', 'API Client', 'api-client.db');
    case 'win32':
      return join(where.env['APPDATA'] ?? join(where.home, 'AppData', 'Roaming'), 'API Client', 'api-client.db');
    case 'linux':
      return join(where.env['XDG_DATA_HOME'] ?? join(where.home, '.local', 'share'), 'api-client', 'api-client.db');
  }
}
