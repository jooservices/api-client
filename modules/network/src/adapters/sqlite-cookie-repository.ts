import type { Connection } from '@api-client/storage';
import type { CookieRepository } from '../application/index.js';
import type { CookieChange, StoredCookie } from '../domain/index.js';

interface Row {
  domain: string;
  path: string;
  name: string;
  value: string;
  host_only: number;
  expires: string;
  http_only: number;
  secure: number;
  same_site: string;
}

const toCookie = (row: Row): StoredCookie => ({
  name: row.name,
  value: row.value,
  domain: row.domain,
  path: row.path,
  expires: row.expires,
  hostOnly: row.host_only === 1,
  httpOnly: row.http_only === 1,
  secure: row.secure === 1,
  sameSite: row.same_site,
});

/** Cookies and the allowed domains in SQLite; every query is scoped to a profile, so a guest's cookies go with it. */
export class SqliteCookieRepository implements CookieRepository {
  public constructor(private readonly connection: Connection) {}

  public list(profileId: string, scope: string): StoredCookie[] {
    return (
      this.connection
        .prepare(
          `SELECT domain, path, name, value, host_only, expires, http_only, secure, same_site FROM cookie
           WHERE profile_id = ? AND scope = ? ORDER BY domain, path, name`,
        )
        .all(profileId, scope) as Row[]
    ).map(toCookie);
  }

  public apply(profileId: string, scope: string, changes: readonly CookieChange[]): void {
    this.connection.transaction(() => {
      for (const change of changes) {
        const { cookie } = change;
        if (change.type === 'remove') {
          this.connection
            .prepare('DELETE FROM cookie WHERE profile_id = ? AND scope = ? AND domain = ? AND path = ? AND name = ?')
            .run(profileId, scope, cookie.domain, cookie.path, cookie.name);
        } else {
          this.connection
            .prepare(
              `INSERT OR REPLACE INTO cookie
               (profile_id, scope, domain, path, name, value, host_only, expires, http_only, secure, same_site)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .run(
              profileId,
              scope,
              cookie.domain,
              cookie.path,
              cookie.name,
              cookie.value,
              cookie.hostOnly ? 1 : 0,
              cookie.expires,
              cookie.httpOnly ? 1 : 0,
              cookie.secure ? 1 : 0,
              cookie.sameSite,
            );
        }
      }
    })();
  }

  public removeDomain(profileId: string, scope: string, domain: string): number {
    return this.connection
      .prepare('DELETE FROM cookie WHERE profile_id = ? AND scope = ? AND domain = ?')
      .run(profileId, scope, domain).changes;
  }

  public allowedDomains(profileId: string): string[] {
    return (
      this.connection
        .prepare('SELECT domain FROM cookie_allowed_domain WHERE profile_id = ? ORDER BY domain')
        .all(profileId) as { domain: string }[]
    ).map((row) => row.domain);
  }

  public allow(profileId: string, domain: string): void {
    this.connection
      .prepare('INSERT OR IGNORE INTO cookie_allowed_domain (profile_id, domain) VALUES (?, ?)')
      .run(profileId, domain);
  }

  public disallow(profileId: string, domain: string): boolean {
    return (
      this.connection
        .prepare('DELETE FROM cookie_allowed_domain WHERE profile_id = ? AND domain = ?')
        .run(profileId, domain).changes > 0
    );
  }
}
