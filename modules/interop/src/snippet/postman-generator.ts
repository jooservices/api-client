import { Request } from 'postman-collection/lib/collection/request';
import generators from 'postman-code-generators';
import { postmanDefinition } from './postman-request.js';
import type { SnippetGenerator, SnippetRequest, SnippetResult, SnippetSettings, SnippetTarget } from './types.js';

/** The generators of Postman that are not targets of the product: Postman's own command line tool. */
const EXCLUDED_LANGUAGES: ReadonlySet<string> = new Set(['postman-cli']);

const idOf = (language: string, variant: string): string => `${language}:${variant}`;

/** A multipart body with a file part: three of the generators (Dart, Objective-C) fail on it when they trim the body. */
const hasFilePart = (request: SnippetRequest): boolean =>
  request.body.mode === 'formData' && request.body.fields.some((field) => field.enabled && field.kind === 'file');

/** The options of the library for the settings of the Code panel. */
function libraryOptions(request: SnippetRequest, settings: SnippetSettings): Record<string, unknown> {
  return {
    indentType: settings.indentType === 'tab' ? 'Tab' : 'Space',
    indentCount: settings.indentCount,
    requestTimeout: settings.timeoutMs,
    // Two generators (cURL, Shell) take the timeout in seconds under another name.
    requestTimeoutInSeconds: Math.ceil(settings.timeoutMs / 1000),
    trimRequestBody: settings.trimBody && !hasFilePart(request),
    followRedirect: settings.followRedirects,
  };
}

/** The message of a failure of the library, which reports a string or an error. */
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** The targets of postman-code-generators, behind the generator port (F-REQ-10). */
export class PostmanGenerator implements SnippetGenerator {
  private readonly byId = new Map<string, { language: string; variant: string }>();
  private readonly list: readonly SnippetTarget[];

  public constructor() {
    this.list = generators
      .getLanguageList()
      .filter((language) => !EXCLUDED_LANGUAGES.has(language.key))
      .flatMap((language) =>
        language.variants.map((variant): SnippetTarget => {
          const id = idOf(language.key, variant.key);
          this.byId.set(id, { language: language.key, variant: variant.key });
          return {
            id,
            language: language.key,
            variant: variant.key,
            label: `${language.label} - ${variant.key}`,
            syntax: language.syntax_mode,
          };
        }),
      );
  }

  public targets(): readonly SnippetTarget[] {
    return this.list;
  }

  public generate(targetId: string, request: SnippetRequest, settings: SnippetSettings): Promise<SnippetResult> {
    const target = this.byId.get(targetId);
    if (target === undefined) return Promise.resolve({ ok: false, message: `Unknown target ${targetId}.` });
    return new Promise((resolve) => {
      try {
        const definition = new Request(postmanDefinition(request));
        generators.convert(
          target.language,
          target.variant,
          definition,
          libraryOptions(request, settings),
          (error, text) => {
            resolve(
              error === null || error === undefined ? { ok: true, text } : { ok: false, message: messageOf(error) },
            );
          },
        );
      } catch (error) {
        resolve({ ok: false, message: messageOf(error) });
      }
    });
  }
}
