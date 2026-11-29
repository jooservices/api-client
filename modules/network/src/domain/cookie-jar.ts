import { parseSetCookie, type ResponseCookie } from './set-cookie.js';

interface Stored {
  readonly cookie: ResponseCookie;
  /** A cookie without a Domain attribute goes back only to the host that set it. */
  readonly hostOnly: boolean;
}

const domainMatches = (host: string, domain: string): boolean => host === domain || host.endsWith(`.${domain}`);

const pathMatches = (requestPath: string, cookiePath: string): boolean =>
  requestPath === cookiePath || requestPath.startsWith(cookiePath.endsWith('/') ? cookiePath : `${cookiePath}/`);

const sameCookie = (a: ResponseCookie, b: ResponseCookie): boolean =>
  a.name === b.name && a.domain === b.domain && a.path === b.path;

const hasDomainAttribute = (line: string): boolean => /;\s*domain\s*=/i.test(line);

/** The cookies of the application in memory (RFC 6265 in short): the jar behind the "Disable cookie jar" setting. */
export class MemoryCookieJar {
  private stored: Stored[] = [];

  public constructor(private readonly now: () => Date = () => new Date()) {}

  /** Stores what a response set; a cookie that is already expired removes the cookie of the same name. */
  public store(url: URL, setCookies: readonly string[]): void {
    const defaults = { host: url.hostname, path: url.pathname };
    for (const line of setCookies) {
      const cookie = parseSetCookie(line, defaults, this.now());
      if (cookie === undefined || !domainMatches(url.hostname, cookie.domain)) continue;
      this.stored = this.stored.filter((entry) => !sameCookie(entry.cookie, cookie));
      if (!this.isExpired(cookie)) this.stored.push({ cookie, hostOnly: !hasDomainAttribute(line) });
    }
  }

  /** The Cookie header for a URL: matching, not expired, `Secure` only over https, longer paths first. */
  public cookieHeader(url: URL): string | undefined {
    const secure = url.protocol === 'https:';
    const matching = this.stored
      .filter(({ cookie }) => !this.isExpired(cookie) && (secure || !cookie.secure))
      .filter(({ cookie, hostOnly }) =>
        hostOnly ? url.hostname === cookie.domain : domainMatches(url.hostname, cookie.domain),
      )
      .map(({ cookie }) => cookie)
      .filter((cookie) => pathMatches(url.pathname, cookie.path))
      .sort((a, b) => b.path.length - a.path.length);
    return matching.length === 0 ? undefined : matching.map((cookie) => `${cookie.name}=${cookie.value}`).join('; ');
  }

  private isExpired(cookie: ResponseCookie): boolean {
    return cookie.expires !== 'Session' && Date.parse(cookie.expires) <= this.now().getTime();
  }
}
