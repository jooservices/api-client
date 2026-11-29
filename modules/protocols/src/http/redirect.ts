import type { Header, HttpOptions } from '@api-client/execution';

/** One request of an exchange: the first one, or one that follows a redirect. */
export interface Hop {
  readonly url: URL;
  readonly method: string;
  readonly headers: readonly Header[];
  readonly body?: Uint8Array;
}

export const REDIRECT_STATUSES: ReadonlySet<number> = new Set([301, 302, 303, 307, 308]);

const lower = (header: Header): string => header.name.toLowerCase();

/** Content headers describe a body; when the body is dropped they go with it. */
const isContentHeader = (header: Header): boolean =>
  lower(header).startsWith('content-') || lower(header) === 'transfer-encoding';

/** A redirect with these statuses becomes a GET: always for 303, and for a POST after 301 and 302. */
function becomesGet(status: number, method: string): boolean {
  return method !== 'HEAD' && (status === 303 || ((status === 301 || status === 302) && method === 'POST'));
}

const withoutReferrer = (headers: readonly Header[]): Header[] =>
  headers.filter((header) => lower(header) !== 'referer');

/** The URL as a Referer value: no credentials and no fragment. */
function refererOf(url: URL): string {
  const clean = new URL(url);
  clean.username = '';
  clean.password = '';
  clean.hash = '';
  return clean.href;
}

export class TooManyRedirectsError extends Error {
  public constructor(public readonly limit: number) {
    super(`More than ${String(limit)} redirects were followed.`);
    this.name = 'TooManyRedirectsError';
  }
}

/** The headers of the next request: the ones that belong to the body, to another host or to the old Referer are dropped. */
function headersFor(hop: Hop, target: URL, toGet: boolean, options: HttpOptions): Header[] {
  const sameHost = target.host === hop.url.host;
  const kept = hop.headers
    .filter((header) => lower(header) !== 'host' && !(toGet && isContentHeader(header)))
    .filter((header) => sameHost || options.followAuthorization || lower(header) !== 'authorization')
    .filter((header) => sameHost || lower(header) !== 'cookie');
  return options.removeReferer
    ? withoutReferrer(kept)
    : [...withoutReferrer(kept), { name: 'Referer', value: refererOf(hop.url) }];
}

/** The target of a Location header, or undefined when it is not a URL. */
function resolve(location: string, base: URL): URL | undefined {
  try {
    return new URL(location, base);
  } catch {
    return undefined;
  }
}

/**
 * The request that follows a redirect response, or undefined when the response is the final one: it is not a
 * redirect, has no usable Location, or redirects are off. The method, the body, the Authorization header and the
 * Referer header follow the redirect settings. Throws when the number of redirects is used up.
 */
export function nextHop(
  hop: Hop,
  status: number,
  location: string | undefined,
  options: HttpOptions,
  followed: number,
): Hop | undefined {
  if (!options.followRedirects || !REDIRECT_STATUSES.has(status) || location === undefined) return undefined;
  const target = resolve(location, hop.url);
  if (target === undefined) return undefined;
  if (followed >= options.maxRedirects) throw new TooManyRedirectsError(options.maxRedirects);
  const toGet = !options.followOriginalMethod && becomesGet(status, hop.method);
  return {
    url: target,
    method: toGet ? 'GET' : hop.method,
    headers: headersFor(hop, target, toGet, options),
    ...(toGet || hop.body === undefined ? {} : { body: hop.body }),
  };
}
