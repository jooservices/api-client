import type { HttpRequest } from '@api-client/requests';

/** What an importer made of a text: a request and the parts it left out, or the reason it could not. */
export type ImportResult =
  | { readonly ok: true; readonly request: HttpRequest; readonly unsupported: readonly string[] }
  | { readonly ok: false; readonly reason: 'notRecognised' | 'syntax' | 'noUrl'; readonly message: string };

/** Turns text of one format into a request (FR-INT-01). */
export interface Importer {
  readonly id: string;
  readonly label: string;
  /** True when the text is written in this importer's format. */
  detect(text: string): boolean;
  run(text: string): ImportResult;
}

/** Writes a request in one format. */
export interface Exporter {
  readonly id: string;
  readonly label: string;
  run(request: HttpRequest): string;
}
