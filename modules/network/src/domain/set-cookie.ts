export interface ResponseCookie {
  readonly name: string;
  readonly value: string;
  readonly domain: string;
  readonly path: string;
  /** An ISO time, or "Session" when the cookie has no expiry. */
  readonly expires: string;
  readonly httpOnly: boolean;
  readonly secure: boolean;
  /** "Strict", "Lax", "None", or an empty string when the cookie does not say. */
  readonly sameSite: string;
}

export interface CookieDefaults {
  /** The host of the request: the domain of a cookie that names none. */
  readonly host: string;
  /** The path of the request: the default path of a cookie is its directory. */
  readonly path: string;
}

const SAME_SITE: Readonly<Record<string, string>> = { strict: 'Strict', lax: 'Lax', none: 'None' };

/** RFC 6265 section 5.1.4: the directory of the request path, or "/" when there is none. */
export function defaultCookiePath(requestPath: string): string {
  if (!requestPath.startsWith('/')) return '/';
  const last = requestPath.lastIndexOf('/');
  return last === 0 ? '/' : requestPath.slice(0, last);
}

function expiry(attributes: ReadonlyMap<string, string>, now: Date): string {
  const maxAge = attributes.get('max-age');
  if (maxAge !== undefined && /^-?\d+$/.test(maxAge)) {
    return new Date(now.getTime() + Number(maxAge) * 1000).toISOString();
  }
  const expires = Date.parse(attributes.get('expires') ?? '');
  return Number.isNaN(expires) ? 'Session' : new Date(expires).toISOString();
}

function attributesOf(parts: readonly string[]): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const part of parts) {
    const at = part.indexOf('=');
    const key = (at < 0 ? part : part.slice(0, at)).trim().toLowerCase();
    attributes.set(key, at < 0 ? '' : part.slice(at + 1).trim());
  }
  return attributes;
}

/** Reads one Set-Cookie header value; a line without a cookie name is not a cookie. */
export function parseSetCookie(line: string, defaults: CookieDefaults, now: Date): ResponseCookie | undefined {
  const [pair = '', ...rest] = line.split(';');
  const equals = pair.indexOf('=');
  const name = (equals < 0 ? '' : pair.slice(0, equals)).trim();
  if (name === '') return undefined;
  const attributes = attributesOf(rest);
  const path = attributes.get('path');
  return {
    name,
    value: pair.slice(equals + 1).trim(),
    domain: (attributes.get('domain') ?? '').replace(/^\./, '') || defaults.host,
    path: path?.startsWith('/') === true ? path : defaultCookiePath(defaults.path),
    expires: expiry(attributes, now),
    httpOnly: attributes.has('httponly'),
    secure: attributes.has('secure'),
    sameSite: SAME_SITE[(attributes.get('samesite') ?? '').toLowerCase()] ?? '',
  };
}

/** Whether a Set-Cookie line names a Domain: without one the cookie goes back only to the host that set it. */
export const hasDomainAttribute = (line: string): boolean => /;\s*domain\s*=/i.test(line);

/** The cookies a response sets: every Set-Cookie header, in order. */
export function cookiesOfResponse(
  headers: readonly { readonly name: string; readonly value: string }[],
  defaults: CookieDefaults,
  now: Date,
): ResponseCookie[] {
  return headers
    .filter((header) => header.name.toLowerCase() === 'set-cookie')
    .flatMap((header) => parseSetCookie(header.value, defaults, now) ?? []);
}
