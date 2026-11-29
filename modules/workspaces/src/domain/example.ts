import { WorkspaceError } from './errors.js';
import { MAX_NAME_LENGTH } from './rules.js';
import { cleanNodeName } from './tree.js';

export const BODY_FORMATS = ['json', 'xml', 'html', 'text', 'raw'] as const;
export type BodyFormat = (typeof BODY_FORMATS)[number];

export interface ExampleHeader {
  readonly key: string;
  readonly value: string;
}

/** The response part of an example: status, headers and body with the format the viewer uses. */
export interface ExampleResponse {
  readonly status: number;
  readonly statusText: string;
  readonly headers: readonly ExampleHeader[];
  readonly body: string;
  readonly format: BodyFormat;
}

/** What the user edits: everything of an example except its identity and times. */
export interface ExampleDraft {
  readonly name: string;
  readonly description: string;
  /** The example request in the text form of a saved request. */
  readonly request: string;
  readonly response: ExampleResponse;
}

export interface Example extends ExampleDraft {
  readonly id: string;
  /** The saved request the example belongs to. */
  readonly requestId: string;
  readonly createdAt: string;
  readonly modifiedAt: string;
}

const TOKEN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const LINE_BREAK = /[\r\n]/;

const invalid = (message: string): WorkspaceError => new WorkspaceError('INVALID_EXAMPLE', message);

function cleanHeader(header: ExampleHeader): ExampleHeader {
  const key = header.key.trim();
  if (!TOKEN.test(key)) throw invalid(`"${key}" is not a valid header name.`);
  if (LINE_BREAK.test(header.value)) throw invalid(`The value of the header "${key}" has a line break.`);
  return { key, value: header.value };
}

/** The response of an example, or an error naming what is wrong: a status from 100 to 599 and valid headers. */
export function cleanResponse(response: ExampleResponse): ExampleResponse {
  if (!Number.isInteger(response.status) || response.status < 100 || response.status > 599) {
    throw invalid('The status code must be a whole number from 100 to 599.');
  }
  return {
    status: response.status,
    statusText: response.statusText.trim(),
    headers: response.headers.map(cleanHeader),
    body: response.body,
    format: response.format,
  };
}

/** The draft with a trimmed name and a valid response. */
export function cleanExample(draft: ExampleDraft): ExampleDraft {
  return {
    name: cleanNodeName(draft.name, MAX_NAME_LENGTH),
    description: draft.description,
    request: draft.request,
    response: cleanResponse(draft.response),
  };
}

const FORMATS: readonly (readonly [RegExp, BodyFormat])[] = [
  [/json/i, 'json'],
  [/html/i, 'html'],
  [/xml/i, 'xml'],
  [/^text\//i, 'text'],
];

/** The body format that fits a Content-Type value; "raw" when it is unknown or missing. */
export function formatOf(contentType: string | undefined): BodyFormat {
  return FORMATS.find(([pattern]) => pattern.test(contentType ?? ''))?.[1] ?? 'raw';
}

/** The response of a new example: 200 OK with an empty JSON body. */
export function emptyResponse(): ExampleResponse {
  return { status: 200, statusText: 'OK', headers: [], body: '', format: 'json' };
}
