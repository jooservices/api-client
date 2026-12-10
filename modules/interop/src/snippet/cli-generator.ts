import { encodeForm, graphqlJson, type Body } from '@api-client/requests';
import { shellQuote } from '../shell-quote.js';
import type { SnippetGenerator, SnippetRequest, SnippetResult, SnippetTarget } from './types.js';

export const CLI_TARGET: SnippetTarget = {
  id: 'apiclient:CLI',
  language: 'apiclient',
  variant: 'CLI',
  label: 'API Client CLI',
  syntax: 'powershell',
};

/** The text a body sends, or undefined for a body the one-line `--body` option cannot carry (files). */
function bodyText(body: Body): string | undefined {
  switch (body.mode) {
    case 'raw':
      return body.text;
    case 'urlEncoded':
      return encodeForm(body.rows);
    case 'graphql':
      return graphqlJson(body.query, body.variables);
    case 'none':
    case 'formData':
    case 'binary':
      return undefined;
  }
}

/** The `apiclient request` command for the request (FR-CLI-04-3); files are not part of a command line. */
function command(request: SnippetRequest): SnippetResult {
  if (request.body.mode === 'formData' || request.body.mode === 'binary') {
    return { ok: false, message: 'A body of files cannot be written as an API Client CLI command.' };
  }
  const text = bodyText(request.body);
  const lines = [
    `apiclient request ${shellQuote(request.url)}`,
    `--method ${shellQuote(request.method)}`,
    ...request.headers.map(({ name, value }) => `--header ${shellQuote(`${name}: ${value}`)}`),
    ...(text === undefined ? [] : [`--body ${shellQuote(text)}`]),
  ];
  return { ok: true, text: lines.join(' \\\n  ') };
}

/** The project's own target: the command of the API Client CLI that sends the request. */
export class CliGenerator implements SnippetGenerator {
  public targets(): readonly SnippetTarget[] {
    return [CLI_TARGET];
  }

  public generate(targetId: string, request: SnippetRequest): Promise<SnippetResult> {
    if (targetId !== CLI_TARGET.id) return Promise.resolve({ ok: false, message: `Unknown target ${targetId}.` });
    try {
      return Promise.resolve(command(request));
    } catch (error) {
      return Promise.resolve({ ok: false, message: (error as Error).message });
    }
  }
}
