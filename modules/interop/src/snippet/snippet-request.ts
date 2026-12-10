import { bodyHeaderInfo, type Body } from '@api-client/requests';
import type { SnippetHeader, SnippetRequest } from './types.js';

/** What the window sends for a request, before the snippet adds what the send adds on its own. */
export interface SnippetSource {
  readonly method: string;
  readonly url: string;
  /** The headers the person (and the authorization) set. */
  readonly headers: readonly SnippetHeader[];
  readonly body: Body;
  /** The Content-Type of the body is made by the send, because no header names one. */
  readonly generatedContentType: boolean;
  /** The Cookie header of the stored cookies of the domain; undefined when there are none or cookies are off. */
  readonly cookie?: string | undefined;
}

const isCookie = (header: SnippetHeader): boolean => header.name.toLowerCase() === 'cookie';

/** The Cookie header: the stored cookies come after a Cookie header the person wrote, joined as one header. */
function withCookie(headers: readonly SnippetHeader[], cookie: string | undefined): readonly SnippetHeader[] {
  if (cookie === undefined) return headers;
  const written = headers.filter(isCookie).map((header) => header.value);
  return [...headers.filter((header) => !isCookie(header)), { name: 'Cookie', value: [...written, cookie].join('; ') }];
}

/**
 * The request a snippet shows: the headers the send adds are in it (the Content-Type of the body, except for a
 * multipart body whose boundary the client makes, and the stored cookies), so that the snippet does what the send does.
 */
export function snippetRequestOf(source: SnippetSource): SnippetRequest {
  const contentType = bodyHeaderInfo(source.body)?.contentType;
  const generated =
    source.generatedContentType && source.body.mode !== 'formData' && contentType !== undefined
      ? [{ name: 'Content-Type', value: contentType }]
      : [];
  return {
    method: source.method,
    url: source.url,
    headers: withCookie([...source.headers, ...generated], source.cookie),
    body: source.body,
  };
}
