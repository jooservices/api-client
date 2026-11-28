/** Standard request header names offered while typing a key (RFC 9110 and the common extensions). */
export const HEADER_NAMES: readonly string[] = [
  'Accept',
  'Accept-Charset',
  'Accept-Encoding',
  'Accept-Language',
  'Authorization',
  'Cache-Control',
  'Connection',
  'Content-Encoding',
  'Content-Language',
  'Content-Length',
  'Content-Type',
  'Cookie',
  'DNT',
  'Date',
  'Expect',
  'Forwarded',
  'From',
  'Host',
  'If-Match',
  'If-Modified-Since',
  'If-None-Match',
  'If-Range',
  'If-Unmodified-Since',
  'Max-Forwards',
  'Origin',
  'Pragma',
  'Prefer',
  'Proxy-Authorization',
  'Range',
  'Referer',
  'TE',
  'Upgrade',
  'Upgrade-Insecure-Requests',
  'User-Agent',
  'Via',
  'X-Api-Key',
  'X-Forwarded-For',
  'X-Forwarded-Host',
  'X-Forwarded-Proto',
  'X-Requested-With',
];

const VALUES: Readonly<Record<string, readonly string[]>> = {
  accept: ['*/*', 'application/json', 'application/xml', 'text/html', 'text/plain', 'application/octet-stream'],
  'accept-encoding': ['gzip, deflate, br', 'gzip', 'deflate', 'br', 'identity'],
  'accept-language': ['en-US,en;q=0.9', 'en', 'vi', 'fr', 'de'],
  authorization: ['Bearer ', 'Basic '],
  'cache-control': ['no-cache', 'no-store', 'max-age=0', 'must-revalidate'],
  connection: ['keep-alive', 'close'],
  'content-encoding': ['gzip', 'deflate', 'br', 'identity'],
  'content-type': [
    'application/json',
    'application/x-www-form-urlencoded',
    'application/xml',
    'application/octet-stream',
    'multipart/form-data',
    'text/plain',
    'text/html',
    'text/xml',
  ],
  expect: ['100-continue'],
  pragma: ['no-cache'],
  'x-requested-with': ['XMLHttpRequest'],
};

/** Header names that start with the typed text, case-insensitively; the whole list for empty text. */
export function suggestHeaderNames(typed: string): string[] {
  const prefix = typed.toLowerCase();
  return HEADER_NAMES.filter((name) => name.toLowerCase().startsWith(prefix));
}

/** Common values of a header (for example the media types of Content-Type); none for an unknown header. */
export function suggestHeaderValues(name: string): readonly string[] {
  return VALUES[name.trim().toLowerCase()] ?? [];
}
