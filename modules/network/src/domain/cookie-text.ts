import type { StoredCookie } from './cookie-jar.js';
import { hasDomainAttribute, parseSetCookie } from './set-cookie.js';

export type CookieProblem = 'DOMAIN_INVALID' | 'NO_NAME' | 'DOMAIN_MISMATCH' | 'ALREADY_EXPIRED';

export class InvalidCookieError extends Error {
  public constructor(public readonly problem: CookieProblem) {
    super(`The cookie is not valid: ${problem}.`);
    this.name = 'InvalidCookieError';
  }
}

const HOST = /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/;
const MAX_DOMAIN_LENGTH = 253;

/** A domain as the cookie manager keeps it: lower case, no leading dot, a plain host name. */
export function normalizeDomain(input: string): string {
  const domain = input.trim().toLowerCase().replace(/^\./, '');
  if (domain.length > MAX_DOMAIN_LENGTH || !HOST.test(domain)) throw new InvalidCookieError('DOMAIN_INVALID');
  return domain;
}

/** The raw form of a cookie that opens for editing: `name=value; Path=/; Expires=...; HttpOnly; Secure`. */
export function formatCookie(cookie: StoredCookie): string {
  return [
    `${cookie.name}=${cookie.value}`,
    ...(cookie.hostOnly ? [] : [`Domain=${cookie.domain}`]),
    `Path=${cookie.path}`,
    ...(cookie.expires === 'Session' ? [] : [`Expires=${new Date(cookie.expires).toUTCString()}`]),
    ...(cookie.httpOnly ? ['HttpOnly'] : []),
    ...(cookie.secure ? ['Secure'] : []),
    ...(cookie.sameSite === '' ? [] : [`SameSite=${cookie.sameSite}`]),
  ].join('; ');
}

/**
 * Reads the raw form a person typed for a domain of the manager. A Domain attribute must name that domain (the cookie
 * would otherwise move to another group); without one the cookie goes back only to the host.
 */
export function cookieFromText(domain: string, raw: string, now: Date): StoredCookie {
  const parsed = parseSetCookie(raw, { host: domain, path: '/' }, now);
  if (parsed === undefined) throw new InvalidCookieError('NO_NAME');
  if (parsed.domain !== domain) throw new InvalidCookieError('DOMAIN_MISMATCH');
  return { ...parsed, hostOnly: !hasDomainAttribute(raw) };
}

/** Whether scripts may reach the cookies of a host: it is an allowed domain or a sub-domain of one. */
export function isDomainAllowed(allowed: readonly string[], host: string): boolean {
  const name = host.toLowerCase();
  return allowed.some((domain) => name === domain || name.endsWith(`.${domain}`));
}
