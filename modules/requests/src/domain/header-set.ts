import { CALCULATED } from './calculated.js';
import type { HttpRequest } from './http-request.js';
import type { Param } from './params.js';
import { parseUrl } from './url.js';

export { CALCULATED };

/** Who set a header: the user, or the part of the client that generated it. */
export type HeaderOrigin = 'user' | 'body' | 'auth' | 'cookie' | 'settings' | 'client';

export interface SentHeader {
  readonly name: string;
  readonly value: string;
}

/** Where each origin is set, for the link next to a generated header. */
export const ORIGIN_SOURCES: Readonly<Record<HeaderOrigin, string>> = {
  user: 'Headers tab',
  body: 'Body tab',
  auth: 'Authorization tab',
  cookie: 'Cookies',
  settings: 'Settings',
  client: 'Built into the client',
};

/** What the generated headers depend on. */
export interface HeaderContext {
  readonly url: string;
  /** The client token of this send; `CALCULATED` when the headers are only displayed. */
  readonly token: string;
  /** Present when the request has a body; the length is unknown (shown as calculated) for multipart and binary. */
  readonly body?: { readonly contentType?: string; readonly length?: number } | undefined;
  readonly authorization?: string;
  readonly cookie?: string;
}

export interface GeneratedHeader extends SentHeader {
  readonly origin: Exclude<HeaderOrigin, 'user'>;
}

/** The headers the client adds by itself: fixed ones, the host of the URL, and those derived from body, auth and cookies. */
export function generatedHeaders(context: HeaderContext): GeneratedHeader[] {
  const host = parseUrl(context.url).host;
  const list: GeneratedHeader[] = [
    { name: 'User-Agent', value: 'APIClient/1', origin: 'settings' },
    { name: 'Accept', value: '*/*', origin: 'settings' },
    { name: 'Accept-Encoding', value: 'identity', origin: 'settings' },
    { name: 'Connection', value: 'keep-alive', origin: 'client' },
    { name: 'Cache-Control', value: 'no-cache', origin: 'settings' },
    { name: 'Host', value: host === '' ? CALCULATED : host, origin: 'client' },
    { name: 'API-Client-Token', value: context.token, origin: 'client' },
  ];
  if (context.body !== undefined) {
    if (context.body.contentType !== undefined) {
      list.push({ name: 'Content-Type', value: context.body.contentType, origin: 'body' });
    }
    const length = context.body.length;
    list.push({ name: 'Content-Length', value: length === undefined ? CALCULATED : String(length), origin: 'body' });
  }
  if (context.authorization !== undefined) {
    list.push({ name: 'Authorization', value: context.authorization, origin: 'auth' });
  }
  if (context.cookie !== undefined) list.push({ name: 'Cookie', value: context.cookie, origin: 'cookie' });
  return list;
}

export type HeaderStatus = 'sent' | 'disabled' | 'overridden';

/** One line of the headers a send would carry, with who set it and whether it is sent. */
export interface HeaderEntry extends SentHeader {
  readonly origin: HeaderOrigin;
  readonly status: HeaderStatus;
}

export interface ResolvedHeaders {
  /** What goes on the wire, in order: generated headers first, then the user's. */
  readonly sent: readonly SentHeader[];
  /** Every line for the hidden-headers view, with its status. */
  readonly entries: readonly HeaderEntry[];
}

const lower = (name: string): string => name.trim().toLowerCase();
const isUsable = (row: Param): boolean => row.enabled && row.key.trim() !== '';

function generatedEntry(
  header: GeneratedHeader,
  userNames: ReadonlySet<string>,
  off: ReadonlySet<string>,
): HeaderEntry {
  const key = lower(header.name);
  if (userNames.has(key)) return { ...header, status: 'overridden' };
  return { ...header, status: off.has(key) ? 'disabled' : 'sent' };
}

/**
 * Merge order: a header the user wrote replaces a generated header of the same name (names compare case-insensitively),
 * a generated header the user switched off is not sent, and the remaining generated headers are sent as they are.
 * User headers are all sent, in order, including repeats.
 */
export function resolveHeaders(request: HttpRequest, context: HeaderContext): ResolvedHeaders {
  const userNames = new Set(request.headers.filter(isUsable).map((row) => lower(row.key)));
  const off = new Set(request.disabledGenerated.map(lower));
  const generated = generatedHeaders(context).map((header) => generatedEntry(header, userNames, off));
  const own: HeaderEntry[] = request.headers
    .filter((row) => row.key.trim() !== '')
    .map((row) => ({
      name: row.key.trim(),
      value: row.value,
      origin: 'user',
      status: row.enabled ? 'sent' : 'disabled',
    }));
  const entries = [...generated, ...own];
  return {
    sent: entries.filter((entry) => entry.status === 'sent').map((entry) => ({ name: entry.name, value: entry.value })),
    entries,
  };
}

/** The Headers tab title carries the number of enabled headers. */
export function headerCount(headers: readonly Param[]): number {
  return headers.filter(isUsable).length;
}

/** Applying a preset adds its headers after the existing ones. */
export function appendHeaders(
  headers: readonly Param[],
  added: readonly { readonly key: string; readonly value: string }[],
): Param[] {
  return [...headers, ...added.map((header) => ({ enabled: true, description: '', ...header }))];
}
