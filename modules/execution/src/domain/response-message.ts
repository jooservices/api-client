import type { Header } from './events.js';

export interface StatusLine {
  readonly httpVersion: string;
  readonly statusCode: number;
  readonly statusMessage: string;
}

/** The headers as lines of `Name: value`, one per line. */
export function headersAsText(headers: readonly Header[]): string {
  return headers.map((header) => `${header.name}: ${header.value}`).join('\n');
}

/** The response as it came on the wire: status line, headers, a blank line and the body (CRLF line ends). */
export function rawHttpMessage(status: StatusLine, headers: readonly Header[], body: string): string {
  const lines = [
    `HTTP/${status.httpVersion} ${String(status.statusCode)} ${status.statusMessage}`.trimEnd(),
    ...headers.map((header) => `${header.name}: ${header.value}`),
  ];
  return `${lines.join('\r\n')}\r\n\r\n${body}`;
}

/** What each common response header means, shown on hover in the Headers tab. */
const EXPLANATIONS: Readonly<Record<string, string>> = {
  'accept-ranges': 'Tells whether the server accepts range requests for the resource.',
  age: 'How long, in seconds, the response has been in a shared cache.',
  allow: 'The methods the resource supports.',
  'cache-control': 'Directives that tell caches how long and in what way the response may be stored.',
  connection: 'Whether the network connection stays open after this response.',
  'content-disposition': 'Whether the body is shown in the page or downloaded, and under what file name.',
  'content-encoding': 'The compression applied to the body.',
  'content-language': 'The natural language of the body.',
  'content-length': 'The size of the body in bytes.',
  'content-location': 'An alternate location of the returned data.',
  'content-range': 'Where the partial body belongs in the full resource.',
  'content-security-policy': 'The sources the page may load content from.',
  'content-type': 'The media type of the body.',
  date: 'When the response was generated.',
  etag: 'A version identifier of the resource, used for conditional requests.',
  expires: 'When the response is no longer fresh.',
  'last-modified': 'When the resource was last changed.',
  link: 'Related resources, such as the next page.',
  location: 'Where to go next: the target of a redirect or the address of a created resource.',
  pragma: 'An old cache directive kept for HTTP/1.0 compatibility.',
  'proxy-authenticate': 'How to authenticate with the proxy.',
  'referrer-policy': 'How much referrer information later requests carry.',
  'retry-after': 'How long to wait before making a new request.',
  server: 'The software the server runs.',
  'set-cookie': 'A cookie the server asks the client to store.',
  'strict-transport-security': 'Tells the browser to use only HTTPS for this site.',
  'transfer-encoding': 'How the body is delivered, such as in chunks.',
  vary: 'The request headers that change the response, so caches keep one copy for each.',
  via: 'The proxies the response passed through.',
  'www-authenticate': 'How to authenticate to get the resource.',
  'x-content-type-options': 'Tells the browser not to guess the media type.',
  'x-frame-options': 'Whether the page may be shown inside a frame.',
  'x-ratelimit-limit': 'How many requests are allowed in the current window.',
  'x-ratelimit-remaining': 'How many requests are left in the current window.',
  'x-request-id': 'An identifier of this request for support and logs.',
};

/** A sentence about the header, or undefined for a header that is not common. */
export function headerExplanation(name: string): string | undefined {
  return EXPLANATIONS[name.trim().toLowerCase()];
}

const EXTENSIONS: Readonly<Record<string, string>> = {
  'application/json': '.json',
  'application/xml': '.xml',
  'text/xml': '.xml',
  'text/html': '.html',
  'text/plain': '.txt',
  'text/css': '.css',
  'text/csv': '.csv',
  'text/javascript': '.js',
  'application/javascript': '.js',
  'application/pdf': '.pdf',
  'application/zip': '.zip',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
  'image/svg+xml': '.svg',
  'image/webp': '.webp',
};

/** The file name offered when the body is saved: `response` with an extension that fits the media type. */
export function suggestedFileName(contentType: string | undefined): string {
  const media = (contentType ?? '').replace(/;.*$/, '').trim().toLowerCase();
  const known = EXTENSIONS[media];
  if (known !== undefined) return `response${known}`;
  if (media.endsWith('+json')) return 'response.json';
  if (media.endsWith('+xml')) return 'response.xml';
  return 'response';
}
