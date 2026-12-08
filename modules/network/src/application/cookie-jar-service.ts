import {
  InvalidCookieError,
  cookieFromText,
  isDomainAllowed,
  isExpired,
  normalizeDomain,
  type CookieChange,
  type StoredCookie,
} from '../domain/index.js';

/** The cookies of a profile. A scope keeps one jar apart from another: "" is the whole profile, else a workspace id. */
export interface CookieRepository {
  list(profileId: string, scope: string): StoredCookie[];
  /** Applies every change or none of them. */
  apply(profileId: string, scope: string, changes: readonly CookieChange[]): void;
  /** Removes every cookie of a domain; returns how many there were. */
  removeDomain(profileId: string, scope: string, domain: string): number;
  allowedDomains(profileId: string): string[];
  allow(profileId: string, domain: string): void;
  disallow(profileId: string, domain: string): boolean;
}

/** The cookies of one domain, as the manager lists them. */
export interface CookieDomain {
  readonly domain: string;
  readonly cookies: readonly StoredCookie[];
}

/** Which cookie an edit replaces. */
export interface CookieKey {
  readonly name: string;
  readonly path: string;
}

export class CookieNotFoundError extends Error {
  public constructor(public readonly cookieName: string) {
    super(`There is no cookie "${cookieName}".`);
    this.name = 'CookieNotFoundError';
  }
}

const byName = (a: StoredCookie, b: StoredCookie): number =>
  a.name.localeCompare(b.name) || a.path.localeCompare(b.path);

/**
 * The cookie jar of a profile (Manage Cookies): what a send starts from, what a response adds, what the person edits,
 * and the domains whose cookies scripts may reach. The send itself keeps cookies in the executor; the changes it made
 * come back here to be saved.
 */
export class CookieJarService {
  public constructor(
    private readonly repository: CookieRepository,
    private readonly now: () => Date,
  ) {}

  /** The cookies a send can use: everything in the jar that has not expired. */
  public forSend(profileId: string, scope: string): StoredCookie[] {
    return this.live(profileId, scope);
  }

  /** Saves what a response changed in the jar of a send. */
  public record(profileId: string, scope: string, changes: readonly CookieChange[]): void {
    if (changes.length > 0) this.repository.apply(profileId, scope, changes);
  }

  /** The domains with their cookies, by domain name; a cookie that has expired is not shown. */
  public domains(profileId: string, scope: string): CookieDomain[] {
    const groups = new Map<string, StoredCookie[]>();
    for (const cookie of this.live(profileId, scope)) {
      groups.set(cookie.domain, [...(groups.get(cookie.domain) ?? []), cookie]);
    }
    return [...groups.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([domain, cookies]) => ({ domain, cookies: cookies.sort(byName) }));
  }

  /** Adds a cookie to a domain from its raw form, or replaces `previous` with it. */
  public save(profileId: string, scope: string, domain: string, raw: string, previous?: CookieKey): StoredCookie {
    const cookie = cookieFromText(normalizeDomain(domain), raw, this.now());
    if (isExpired(cookie, this.now())) throw new InvalidCookieError('ALREADY_EXPIRED');
    const removal: CookieChange[] =
      previous === undefined
        ? []
        : [{ type: 'remove', cookie: { ...cookie, name: previous.name, path: previous.path } }];
    this.repository.apply(profileId, scope, [...removal, { type: 'put', cookie }]);
    return cookie;
  }

  public remove(profileId: string, scope: string, domain: string, key: CookieKey): void {
    const found = this.repository
      .list(profileId, scope)
      .find((cookie) => cookie.domain === domain && cookie.name === key.name && cookie.path === key.path);
    if (found === undefined) throw new CookieNotFoundError(key.name);
    this.repository.apply(profileId, scope, [{ type: 'remove', cookie: found }]);
  }

  /** "Delete all" for a domain; returns how many cookies went. */
  public removeDomain(profileId: string, scope: string, domain: string): number {
    return this.repository.removeDomain(profileId, scope, domain);
  }

  public allowlist(profileId: string): string[] {
    return this.repository.allowedDomains(profileId).sort();
  }

  public allow(profileId: string, domain: string): string[] {
    this.repository.allow(profileId, normalizeDomain(domain));
    return this.allowlist(profileId);
  }

  public disallow(profileId: string, domain: string): string[] {
    this.repository.disallow(profileId, normalizeDomain(domain));
    return this.allowlist(profileId);
  }

  /** Scripts reach the cookies of a host only when it is an allowed domain or one of its sub-domains. */
  public scriptsMayAccess(profileId: string, host: string): boolean {
    return isDomainAllowed(this.repository.allowedDomains(profileId), host);
  }

  private live(profileId: string, scope: string): StoredCookie[] {
    return this.repository.list(profileId, scope).filter((cookie) => !isExpired(cookie, this.now()));
  }
}
