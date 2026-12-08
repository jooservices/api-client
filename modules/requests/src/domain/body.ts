import { CALCULATED } from './calculated.js';
import { beautifyJson, removeComments, validateJson, type JsonProblem } from './json-text.js';
import type { Param } from './params.js';

/** Bumped when the stored shape of a body changes, so older bodies can be migrated. */
export const BODY_SCHEMA_VERSION = 1;

export type RawLanguage = 'text' | 'javascript' | 'json' | 'html' | 'xml';

/** A row of a form-data body: a text value, or one or more files (a file key may repeat per file). */
export interface FormField {
  readonly enabled: boolean;
  readonly key: string;
  readonly kind: 'text' | 'file';
  readonly value: string;
  readonly files: readonly string[];
  /** Optional content type of the part; empty means the default of its kind. */
  readonly contentType: string;
  readonly description: string;
}

interface Versioned {
  readonly schemaVersion: typeof BODY_SCHEMA_VERSION;
}

export type Body = Versioned &
  (
    | { readonly mode: 'none' }
    | { readonly mode: 'formData'; readonly fields: readonly FormField[] }
    | { readonly mode: 'urlEncoded'; readonly rows: readonly Param[] }
    | { readonly mode: 'raw'; readonly language: RawLanguage; readonly text: string; readonly allowComments: boolean }
    | { readonly mode: 'binary'; readonly path: string }
    | { readonly mode: 'graphql'; readonly query: string; readonly variables: string }
  );

export type BodyMode = Body['mode'];

export const BODY_MODES: readonly { readonly mode: BodyMode; readonly label: string }[] = [
  { mode: 'none', label: 'none' },
  { mode: 'formData', label: 'form-data' },
  { mode: 'urlEncoded', label: 'x-www-form-urlencoded' },
  { mode: 'raw', label: 'raw' },
  { mode: 'binary', label: 'binary' },
  { mode: 'graphql', label: 'GraphQL' },
];

export const RAW_LANGUAGES: readonly { readonly language: RawLanguage; readonly label: string }[] = [
  { language: 'text', label: 'Text' },
  { language: 'javascript', label: 'JavaScript' },
  { language: 'json', label: 'JSON' },
  { language: 'html', label: 'HTML' },
  { language: 'xml', label: 'XML' },
];

const RAW_CONTENT_TYPES: Readonly<Record<RawLanguage, string>> = {
  text: 'text/plain',
  javascript: 'application/javascript',
  json: 'application/json',
  html: 'text/html',
  xml: 'application/xml',
};

export const NO_BODY: Body = { schemaVersion: BODY_SCHEMA_VERSION, mode: 'none' };

/** An empty body of the given mode. */
export function emptyBody(mode: BodyMode): Body {
  const base = { schemaVersion: BODY_SCHEMA_VERSION } as const;
  switch (mode) {
    case 'none':
      return NO_BODY;
    case 'formData':
      return { ...base, mode, fields: [] };
    case 'urlEncoded':
      return { ...base, mode, rows: [] };
    case 'raw':
      return { ...base, mode, language: 'text', text: '', allowComments: false };
    case 'binary':
      return { ...base, mode, path: '' };
    case 'graphql':
      return { ...base, mode, query: '', variables: '' };
  }
}

/** Choosing another mode starts it empty; choosing the current mode keeps what is there. */
export function withBodyMode(body: Body, mode: BodyMode): Body {
  return body.mode === mode ? body : emptyBody(mode);
}

/** A new, empty text row. */
export const BLANK_FIELD: FormField = {
  enabled: true,
  key: '',
  kind: 'text',
  value: '',
  files: [],
  contentType: '',
  description: '',
};

const encoder = new TextEncoder();
const utf8Length = (text: string): number => encoder.encode(text).length;

/** What the Headers tab needs to know about a body: the content type it sets and its length when known up front. */
export interface BodyHeaderInfo {
  readonly contentType?: string;
  readonly length?: number;
}

/** Undefined when the request has no body, so it carries no Content-Type and no Content-Length. */
export function bodyHeaderInfo(body: Body): BodyHeaderInfo | undefined {
  switch (body.mode) {
    case 'none':
      return undefined;
    case 'formData':
      return { contentType: `multipart/form-data; boundary=${CALCULATED}` };
    case 'binary':
      return {};
    case 'urlEncoded':
      return {
        contentType: 'application/x-www-form-urlencoded',
        length: utf8Length(encodeForm(body.rows)),
      };
    case 'raw':
      return { contentType: RAW_CONTENT_TYPES[body.language], length: utf8Length(body.text) };
    case 'graphql':
      return { contentType: 'application/json', length: utf8Length(graphqlJson(body.query, body.variables)) };
  }
}

export class BodyError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'BodyError';
  }
}

const usable = (row: Param): boolean => row.enabled && row.key !== '';

/** Rows as `application/x-www-form-urlencoded`: names and values percent-encoded, a space written as `+`. */
export function encodeForm(rows: readonly Param[]): string {
  return new URLSearchParams(rows.filter(usable).map((row): [string, string] => [row.key, row.value])).toString();
}

/** The JSON of a GraphQL request over HTTP; empty variables are left out. */
export function graphqlJson(query: string, variables: string): string {
  if (variables.trim() === '') return JSON.stringify({ query });
  const plain = removeComments(variables);
  if (validateJson(plain, false) !== undefined) throw new BodyError('The GraphQL variables are not valid JSON.');
  return JSON.stringify({ query, variables: JSON.parse(plain) as unknown });
}

/** JSON longer than this is not checked while editing: reading 10 MB on every pause would block the window. */
export const VALIDATION_LIMIT = 1_000_000;

/** True when the body is JSON that is too long to be checked while editing. */
export function validationSkipped(body: Body): boolean {
  return body.mode === 'raw' && body.language === 'json' && body.text.length > VALIDATION_LIMIT;
}

/** The first thing wrong with the body, for the problem line of the editor; only JSON bodies can be wrong. */
export function bodyProblem(body: Body): JsonProblem | undefined {
  if (validationSkipped(body)) return undefined;
  if (body.mode === 'raw' && body.language === 'json') return validateJson(body.text, body.allowComments);
  if (body.mode === 'graphql' && body.variables.trim() !== '') return validateJson(body.variables, true);
  return undefined;
}

/** Reads files and invents multipart boundaries: the two things a pure model cannot do. */
export interface BodyIo {
  readFile(path: string): Promise<Uint8Array>;
  boundary(): string;
  /** The file name a part carries when it is not the last segment of the stored reference (embedded files). */
  displayName?(path: string): string | undefined;
}

export interface SerializedBody {
  readonly bytes: Uint8Array;
  /** The content type the body sets, when it sets one (a binary body does not). */
  readonly contentType?: string;
}

const quote = (value: string): string => value.replace(/"/g, '%22').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
/** The last segment of a path written with `/` or `\\`. */
export const fileName = (path: string): string => path.replace(/^.*[\\/]/, '');

async function multipart(fields: readonly FormField[], io: BodyIo): Promise<SerializedBody> {
  const boundary = io.boundary();
  const parts: Uint8Array[] = [];
  const text = (value: string): void => {
    parts.push(encoder.encode(value));
  };
  for (const field of fields.filter((candidate) => candidate.enabled && candidate.key !== '')) {
    const disposition = `Content-Disposition: form-data; name="${quote(field.key)}"`;
    if (field.kind === 'text') {
      const type = field.contentType === '' ? '' : `\r\nContent-Type: ${field.contentType}`;
      text(`--${boundary}\r\n${disposition}${type}\r\n\r\n${field.value}\r\n`);
      continue;
    }
    for (const path of field.files) {
      const type = field.contentType === '' ? 'application/octet-stream' : field.contentType;
      text(
        `--${boundary}\r\n${disposition}; filename="${quote(io.displayName?.(path) ?? fileName(path))}"\r\nContent-Type: ${type}\r\n\r\n`,
      );
      parts.push(await io.readFile(path));
      text('\r\n');
    }
  }
  text(`--${boundary}--\r\n`);
  const bytes = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  parts.reduce((offset, part) => {
    bytes.set(part, offset);
    return offset + part.length;
  }, 0);
  return { bytes, contentType: `multipart/form-data; boundary=${boundary}` };
}

/** The bytes and content type a Send carries; undefined when the request has no body. */
export async function serializeBody(body: Body, io: BodyIo): Promise<SerializedBody | undefined> {
  switch (body.mode) {
    case 'none':
      return undefined;
    case 'formData':
      return multipart(body.fields, io);
    case 'urlEncoded':
      return { bytes: encoder.encode(encodeForm(body.rows)), contentType: 'application/x-www-form-urlencoded' };
    case 'raw':
      return { bytes: encoder.encode(body.text), contentType: RAW_CONTENT_TYPES[body.language] };
    case 'binary':
      return body.path === '' ? undefined : { bytes: await io.readFile(body.path) };
    case 'graphql':
      return { bytes: encoder.encode(graphqlJson(body.query, body.variables)), contentType: 'application/json' };
  }
}

/** Beautify: raw JSON is re-indented; a body that is not valid JSON, or not JSON at all, is returned as it is. */
export function beautifyBody(body: Body): Body {
  if (body.mode !== 'raw' || body.language !== 'json') return body;
  const result = beautifyJson(body.text, body.allowComments);
  return 'text' in result ? { ...body, text: result.text } : body;
}
