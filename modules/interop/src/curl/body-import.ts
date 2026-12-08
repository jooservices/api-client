import {
  BLANK_FIELD,
  BODY_SCHEMA_VERSION,
  NO_BODY,
  type Body,
  type FormField,
  type Param,
  type RawLanguage,
} from '@api-client/requests';
import type { DataPart, FormPart, ParsedCurl } from './options.js';

export interface MappedBody {
  readonly body: Body;
  /** The content type cURL sends when the command names none and the body does not set by itself. */
  readonly impliedContentType: string | undefined;
  readonly unsupported: readonly string[];
}

const FORM_TYPE = 'application/x-www-form-urlencoded';

/** curl's `--data-urlencode` encoding: everything but letters, digits and `-._~` is percent-encoded. */
function urlencode(text: string): string {
  return encodeURIComponent(text).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** `name=content`, `=content` and `content` are encoded; `@file` and `name@file` need a file and are not imported. */
function encodeUrlencodePart(value: string): string | undefined {
  if (/^[^=]*@/.test(value)) return undefined;
  const equals = value.indexOf('=');
  if (equals === -1) return urlencode(value);
  const name = value.slice(0, equals);
  return `${name === '' ? '' : `${name}=`}${urlencode(value.slice(equals + 1))}`;
}

const FILE_OPTION: Readonly<Record<DataPart['kind'], string>> = {
  text: '-d @file',
  raw: '--data-raw @file',
  binary: '--data-binary @file',
  urlencode: '--data-urlencode @file',
};

/** The text of one `-d` piece; undefined when the piece names a file. */
function pieceOf(part: DataPart): string | undefined {
  if (part.kind === 'urlencode') return encodeUrlencodePart(part.value);
  if (part.kind === 'raw') return part.value;
  return part.value.startsWith('@') ? undefined : part.value;
}

interface Text {
  readonly value: string;
  readonly unsupported: readonly string[];
}

/** The pieces joined with `&` as cURL does; pieces that name a file are left out and reported. */
function joinData(parts: readonly DataPart[]): Text {
  const unsupported: string[] = [];
  const pieces: string[] = [];
  for (const part of parts) {
    const piece = pieceOf(part);
    if (piece === undefined) {
      if (!unsupported.includes(FILE_OPTION[part.kind])) unsupported.push(FILE_OPTION[part.kind]);
    } else {
      pieces.push(piece);
    }
  }
  return { value: pieces.join('&'), unsupported };
}

function decode(text: string): string | undefined {
  try {
    return decodeURIComponent(text.replace(/\+/g, ' '));
  } catch {
    return undefined;
  }
}

/** The rows of `a=1&b=2`, or nothing when the text is not made of such pairs. */
function pairs(text: string): Param[] | undefined {
  const rows: Param[] = [];
  for (const segment of text.split('&')) {
    const equals = segment.indexOf('=');
    const key = equals === -1 ? undefined : decode(segment.slice(0, equals));
    const value = equals === -1 ? undefined : decode(segment.slice(equals + 1));
    if (key === undefined || value === undefined || key === '') return undefined;
    rows.push({ enabled: true, key, value, description: '' });
  }
  return rows;
}

const LANGUAGES: readonly (readonly [RegExp, RawLanguage])[] = [
  [/^application\/(.+\+)?json$/, 'json'],
  [/^(application|text)\/(.+\+)?xml$/, 'xml'],
  [/^text\/html$/, 'html'],
  [/^(application|text)\/javascript$/, 'javascript'],
];

/** The editor mode for a media type; plain text for the types it has no mode for. */
function languageOf(mediaType: string): RawLanguage {
  return LANGUAGES.find(([pattern]) => pattern.test(mediaType))?.[1] ?? 'text';
}

const raw = (text: string, language: RawLanguage): Body => ({
  schemaVersion: BODY_SCHEMA_VERSION,
  mode: 'raw',
  language,
  text,
  allowComments: false,
});

/** `-d` text: `a=1&b=2` under the form type becomes a table, a media type picks the mode, the rest is plain text. */
function textBody(text: string, mediaType: string | undefined): { body: Body; implied: string | undefined } {
  if (mediaType !== undefined && mediaType !== FORM_TYPE)
    return { body: raw(text, languageOf(mediaType)), implied: undefined };
  const rows = pairs(text);
  if (rows !== undefined)
    return { body: { schemaVersion: BODY_SCHEMA_VERSION, mode: 'urlEncoded', rows }, implied: undefined };
  return { body: raw(text, 'text'), implied: mediaType === undefined ? FORM_TYPE : undefined };
}

const stripQuotes = (text: string): string => text.replace(/^"(.*)"$/, '$1');

/** `name=value`, `name=value;type=x`, `name=@path;type=x`; `name=<path` reads a file into a text value. */
function formField(part: FormPart, unsupported: string[]): FormField | undefined {
  const equals = part.value.indexOf('=');
  const key = equals === -1 ? part.value : part.value.slice(0, equals);
  const value = equals === -1 ? '' : part.value.slice(equals + 1);
  if (part.literal) return { ...BLANK_FIELD, key, value };
  if (value.startsWith('<')) {
    unsupported.push('-F name=<file');
    return undefined;
  }
  const isFile = value.startsWith('@');
  const [content = '', ...options] = (isFile ? value.slice(1) : value).split(';');
  const contentType = (
    options.map((option) => /^\s*type=(.*)$/.exec(option)?.[1]).find((type) => type !== undefined) ?? ''
  ).trim();
  if (isFile) return { ...BLANK_FIELD, key, kind: 'file', files: [stripQuotes(content)], contentType };
  return { ...BLANK_FIELD, key, value: contentType === '' ? value : content, contentType };
}

function formBody(parts: readonly FormPart[]): MappedBody {
  const unsupported: string[] = [];
  const fields = parts.map((part) => formField(part, unsupported)).filter((field) => field !== undefined);
  const note = [...new Set(unsupported)];
  return {
    body: { schemaVersion: BODY_SCHEMA_VERSION, mode: 'formData', fields },
    impliedContentType: undefined,
    unsupported: note,
  };
}

/** The body a command line describes: `-F` makes a form, one `--data-binary @file` a file body, other data text. */
export function mapBody(parsed: ParsedCurl, mediaType: string | undefined): MappedBody {
  if (parsed.forms.length > 0) return formBody(parsed.forms);
  if (parsed.data.length === 0) return { body: NO_BODY, impliedContentType: undefined, unsupported: [] };
  const [only] = parsed.data;
  if (parsed.data.length === 1 && only?.kind === 'binary' && only.value.startsWith('@')) {
    const path = only.value.slice(1);
    return {
      body: { schemaVersion: BODY_SCHEMA_VERSION, mode: 'binary', path },
      impliedContentType: undefined,
      unsupported: [],
    };
  }
  const text = joinData(parsed.data);
  const mapped = textBody(text.value, mediaType);
  return { body: mapped.body, impliedContentType: mapped.implied, unsupported: text.unsupported };
}
