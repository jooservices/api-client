import { ALLOWED, encodeComponent } from './encoding.js';

export interface UrlParts {
  readonly scheme: string | undefined;
  readonly userinfo: string | undefined;
  readonly host: string;
  readonly path: string;
  readonly query: string | undefined;
  readonly fragment: string | undefined;
}

const PATTERN = /^(?:([A-Za-z][A-Za-z0-9+.-]*):\/\/)?(?:([^/?#]*)@)?([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/;

/** Splits a URL text into its components; `serializeUrl` restores it. Text with a line break is kept whole as the host. */
export function parseUrl(text: string): UrlParts {
  const match = PATTERN.exec(text);
  if (match === null) {
    return { scheme: undefined, userinfo: undefined, host: text, path: '', query: undefined, fragment: undefined };
  }
  return {
    scheme: match[1],
    userinfo: match[2],
    host: String(match[3]),
    path: String(match[4]),
    query: match[5],
    fragment: match[6],
  };
}

export function serializeUrl(parts: UrlParts): string {
  return (
    (parts.scheme === undefined ? '' : `${parts.scheme}://`) +
    (parts.userinfo === undefined ? '' : `${parts.userinfo}@`) +
    parts.host +
    parts.path +
    (parts.query === undefined ? '' : `?${parts.query}`) +
    (parts.fragment === undefined ? '' : `#${parts.fragment}`)
  );
}

/**
 * A missing scheme defaults to `http://` and is shown (FR-REQ-02-6). Empty text and text that starts with a variable
 * (which may hold the scheme) are left alone.
 */
export function ensureScheme(text: string): string {
  const trimmed = text.trim();
  if (trimmed === '' || trimmed.startsWith('{{') || /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(trimmed)) return text;
  return `http://${trimmed}`;
}

/** The URL with every component encoded per its rules; the host is never changed. */
export function encodeUrl(text: string): string {
  const parts = parseUrl(text);
  return serializeUrl({
    ...parts,
    userinfo: parts.userinfo === undefined ? undefined : encodeComponent(parts.userinfo, ALLOWED.userinfo),
    path: encodeComponent(parts.path, ALLOWED.path),
    query: parts.query === undefined ? undefined : encodeComponent(parts.query, ALLOWED.query),
    fragment: parts.fragment === undefined ? undefined : encodeComponent(parts.fragment, ALLOWED.fragment),
  });
}
