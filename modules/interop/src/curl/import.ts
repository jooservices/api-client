import {
  ensureScheme,
  isValidMethod,
  newHttpRequest,
  withBody,
  withHeaders,
  withMethod,
  withSetting,
  withUrl,
  withVerifyTls,
  type HttpRequest,
  type Param,
} from '@api-client/requests';
import { mapBody } from './body-import.js';
import { parseArguments, type ParsedCurl } from './options.js';
import { tokenize, type CurlSyntaxError } from './tokenize.js';
import type { ImportResult } from '../types.js';

const COMMAND = /^\s*curl(\.exe)?(\s|$)/i;

/** True when the text starts with the `curl` command (also `curl.exe`), so pasting it is an import. */
export function looksLikeCurl(text: string): boolean {
  return COMMAND.test(text);
}

const ACCEPT_ENCODING = 'gzip, deflate, br';

const header = (key: string, value: string): Param => ({ enabled: true, key, value, description: '' });

/** `Name: value` as a row; a header without a colon or without a value removes nothing here and is left out. */
function headerRow(line: string): Param | undefined {
  const colon = line.indexOf(':');
  if (colon <= 0) return undefined;
  const value = line.slice(colon + 1).trim();
  return value === '' ? undefined : header(line.slice(0, colon).trim(), value);
}

const hasHeader = (rows: readonly Param[], name: string): boolean =>
  rows.some((row) => row.key.toLowerCase() === name.toLowerCase());

const mediaTypeOf = (rows: readonly Param[]): string | undefined =>
  rows
    .find((row) => row.key.toLowerCase() === 'content-type')
    ?.value.split(';')[0]
    ?.trim()
    .toLowerCase();

/** The text as the bytes of UTF-8 would be written in Latin-1, which `btoa` accepts. */
function base64(text: string): string {
  return btoa(Array.from(new TextEncoder().encode(text), (byte) => String.fromCharCode(byte)).join(''));
}

/** `-u user:password` is a Basic `Authorization` header until the authorization tab can hold it (APIC-19 follow-up). */
function basicAuthorization(user: string): string {
  return `Basic ${base64(user.includes(':') ? user : `${user}:`)}`;
}

/** The headers of the command, then the ones the options imply (`-u`, `-b`, `--compressed`) unless one was written. */
function headersOf(parsed: ParsedCurl, unsupported: string[]): Param[] {
  const rows = parsed.headers.flatMap((line) => headerRow(line) ?? []);
  const implied: [string, string | undefined][] = [
    ['Authorization', parsed.user === undefined ? undefined : basicAuthorization(parsed.user)],
    ['Accept-Encoding', parsed.compressed ? ACCEPT_ENCODING : undefined],
    ['Cookie', cookieOf(parsed.cookie, unsupported)],
  ];
  for (const [name, value] of implied) {
    if (value !== undefined && !hasHeader(rows, name)) rows.push(header(name, value));
  }
  return rows;
}

/** `-b` holds cookies when it has a `=`; otherwise it names a cookie file, which is not read. */
function cookieOf(cookie: string | undefined, unsupported: string[]): string | undefined {
  if (cookie === undefined) return undefined;
  if (cookie.includes('=')) return cookie;
  unsupported.push('-b file');
  return undefined;
}

function methodOf(parsed: ParsedCurl, hasBody: boolean, unsupported: string[]): string {
  if (parsed.method === undefined) return hasBody ? 'POST' : 'GET';
  if (isValidMethod(parsed.method)) return parsed.method;
  unsupported.push(`-X ${parsed.method}`);
  return hasBody ? 'POST' : 'GET';
}

function build(parsed: ParsedCurl, url: string): { request: HttpRequest; unsupported: string[] } {
  const unsupported = [...parsed.unsupported];
  if (parsed.urls.length > 1) unsupported.push('more than one URL');
  const rows = headersOf(parsed, unsupported);
  const mapped = mapBody(parsed, mediaTypeOf(rows));
  unsupported.push(...mapped.unsupported);
  if (mapped.impliedContentType !== undefined) rows.push(header('Content-Type', mapped.impliedContentType));
  const hasBody = mapped.body.mode !== 'none';
  let request = withUrl(newHttpRequest(), ensureScheme(url));
  request = withMethod(request, methodOf(parsed, hasBody, unsupported));
  request = withHeaders(withBody(request, mapped.body), rows);
  request = withVerifyTls(request, !parsed.insecure);
  return { request: withSetting(request, 'followRedirects', parsed.location), unsupported };
}

/**
 * A cURL command, in Bash or Windows CMD quoting, as a request. Options that are not imported come back in
 * `unsupported`, as they were written, so the person sees what was left out (FR-INT-01-2).
 */
export function importCurl(text: string): ImportResult {
  if (!looksLikeCurl(text)) return { ok: false, reason: 'notRecognised', message: 'The text is not a cURL command.' };
  try {
    const parsed = parseArguments(tokenize(text).slice(1));
    const [url] = parsed.urls;
    if (url === undefined) return { ok: false, reason: 'noUrl', message: 'The cURL command has no URL.' };
    const built = build(parsed, url);
    return { ok: true, request: built.request, unsupported: [...new Set(built.unsupported)] };
  } catch (error) {
    // The tokenizer and the option parser only ever throw CurlSyntaxError.
    return { ok: false, reason: 'syntax', message: (error as CurlSyntaxError).message };
  }
}
