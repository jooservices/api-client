import type { Body } from '@api-client/requests';

/** One entry of the language dropdown: a language and the library the snippet is written for. */
export interface SnippetTarget {
  /** Stable id, `language:variant`; it is what the Code panel remembers as the last language. */
  readonly id: string;
  readonly language: string;
  readonly variant: string;
  /** What the dropdown shows, such as `NodeJs - Axios`. */
  readonly label: string;
  /** The syntax the snippet is highlighted in. */
  readonly syntax: string;
}

/** The per-language settings of the Code panel (FR-REQ-10-4). */
export interface SnippetSettings {
  readonly indentType: 'space' | 'tab';
  readonly indentCount: number;
  readonly trimBody: boolean;
  readonly followRedirects: boolean;
  /** Milliseconds after which the generated request gives up; 0 means no timeout. */
  readonly timeoutMs: number;
  /** Whether the cookies stored for the domain are part of the snippet (FR-REQ-10-3). */
  readonly includeCookies: boolean;
}

export const DEFAULT_SNIPPET_SETTINGS: SnippetSettings = {
  indentType: 'space',
  indentCount: 2,
  trimBody: true,
  followRedirects: true,
  timeoutMs: 0,
  includeCookies: true,
};

export interface SnippetHeader {
  readonly name: string;
  readonly value: string;
}

/** What a snippet describes: the request as it is sent, variables and authorization already in. */
export interface SnippetRequest {
  readonly method: string;
  readonly url: string;
  readonly headers: readonly SnippetHeader[];
  readonly body: Body;
}

/** The text of a snippet, or the reason the target has none for this request. */
export type SnippetResult =
  { readonly ok: true; readonly text: string } | { readonly ok: false; readonly message: string };

/** Writes a request as code. Generators are listed in the registry; the Code panel and the CLI use the same ones. */
export interface SnippetGenerator {
  targets(): readonly SnippetTarget[];
  /** The snippet of the request for one of this generator's targets. */
  generate(targetId: string, request: SnippetRequest, settings: SnippetSettings): Promise<SnippetResult>;
}
