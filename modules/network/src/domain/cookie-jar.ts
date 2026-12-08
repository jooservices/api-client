import { hasDomainAttribute, parseSetCookie, type ResponseCookie } from './set-cookie.js';

/** A cookie of the jar: what the response said, and whether it goes back only to the host that set it. */
export interface StoredCookie extends ResponseCookie {
  /** A cookie without a Domain attribute goes back only to the host that set it. */
  readonly hostOnly: boolean;
}

/** What storing a response did to the jar: the cookie is saved (new or replaced), or the cookie of that name is gone. */
export type CookieChange =
  { readonly type: 'put'; readonly cookie: StoredCookie } | { readonly type: 'remove'; readonly cookie: StoredCookie };

const domainMatches = (host: string, domain: string): boolean => host === domain || host.endsWith(`.${domain}`);

const pathMatches = (requestPath: string, cookiePath: string): boolean =>
  requestPath === cookiePath || requestPath.startsWith(cookiePath.endsWith('/') ? cookiePath : `${cookiePath}/`);

/** Two cookies are the same cookie when name, domain and path agree (RFC 6265 section 5.3). */
export const sameCookie = (a: ResponseCookie, b: ResponseCookie): boolean =>
  a.name === b.name && a.domain === b.domain && a.path === b.path;

/** A cookie is expired when its time has come; a session cookie never is. */
export const isExpired = (cookie: ResponseCookie, now: Date): boolean =>
  cookie.expires !== 'Session' && Date.parse(cookie.expires) <= now.getTime();

/**
 * The cookies of the application in memory (RFC 6265 in short): the jar behind the "Disable cookie jar" setting.
 * `SameSite` is a rule about requests that a page makes to another site; every request here is made by the person, so
 * Strict and Lax cookies are sent, and a `SameSite=None` cookie that is not `Secure` is refused as a browser would.
 */
export class MemoryCookieJar {
  private stored: StoredCookie[];

  public constructor(
    private readonly now: () => Date = () => new Date(),
    initial: readonly StoredCookie[] = [],
  ) {
    this.stored = [...initial];
  }

  /** Every cookie that has not expired. */
  public list(): StoredCookie[] {
    return this.stored.filter((cookie) => !isExpired(cookie, this.now()));
  }

  /**
   * Stores what a response set; a cookie that is already expired removes the cookie of the same name. Returns what
   * changed, so the caller can keep a persistent copy.
   */
  public store(url: URL, setCookies: readonly string[]): CookieChange[] {
    const defaults = { host: url.hostname, path: url.pathname };
    const changes: CookieChange[] = [];
    for (const line of setCookies) {
      const parsed = parseSetCookie(line, defaults, this.now());
      if (parsed === undefined || !domainMatches(url.hostname, parsed.domain)) continue;
      if (parsed.sameSite === 'None' && !parsed.secure) continue;
      const cookie = { ...parsed, hostOnly: !hasDomainAttribute(line) };
      this.stored = this.stored.filter((entry) => !sameCookie(entry, cookie));
      if (isExpired(cookie, this.now())) {
        changes.push({ type: 'remove', cookie });
      } else {
        this.stored.push(cookie);
        changes.push({ type: 'put', cookie });
      }
    }
    return changes;
  }

  /** The Cookie header for a URL: matching, not expired, `Secure` only over https, longer paths first. */
  public cookieHeader(url: URL): string | undefined {
    const secure = url.protocol === 'https:';
    const matching = this.list()
      .filter((cookie) => secure || !cookie.secure)
      .filter((cookie) =>
        cookie.hostOnly ? url.hostname === cookie.domain : domainMatches(url.hostname, cookie.domain),
      )
      .filter((cookie) => pathMatches(url.pathname, cookie.path))
      .sort((a, b) => b.path.length - a.path.length);
    return matching.length === 0 ? undefined : matching.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  }
}
