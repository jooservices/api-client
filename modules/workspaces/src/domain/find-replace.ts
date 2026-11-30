import type { NodeKind } from './tree.js';

/** The parts of an element that find and replace can change. */
export type ReplaceField = 'name' | 'description' | 'url' | 'headers' | 'body';

export const REPLACE_FIELDS: readonly ReplaceField[] = ['name', 'description', 'url', 'headers', 'body'];

/** What the user asked to find and what to put in its place. */
export interface FindSpec {
  readonly find: string;
  readonly replace: string;
  readonly regex: boolean;
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
  /** The fields to look in; none means every field. */
  readonly fields: readonly ReplaceField[];
  /** The kinds of element to look at; none means every kind. */
  readonly kinds: readonly NodeKind[];
  /** A collection or folder to limit the search to; undefined means the whole workspace. */
  readonly scopeId: string | undefined;
}

export type FindProblem = 'EMPTY' | 'INVALID_PATTERN' | 'MATCHES_EMPTY_TEXT';

export class FindError extends Error {
  public constructor(
    public readonly problem: FindProblem,
    message: string,
  ) {
    super(message);
    this.name = 'FindError';
  }
}

const escapeLiteral = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The pattern of a spec; text that is not a valid pattern, or that would match nothing at all, is refused. */
export function compilePattern(spec: FindSpec): RegExp {
  if (spec.find === '') throw new FindError('EMPTY', 'Enter the text to find.');
  const source = spec.regex ? spec.find : escapeLiteral(spec.find);
  const bounded = spec.wholeWord ? `(?<!\\w)(?:${source})(?!\\w)` : source;
  let pattern: RegExp;
  try {
    pattern = new RegExp(bounded, spec.caseSensitive ? 'g' : 'gi');
  } catch (error) {
    throw new FindError('INVALID_PATTERN', (error as Error).message);
  }
  if (pattern.test('')) throw new FindError('MATCHES_EMPTY_TEXT', 'The pattern matches empty text.');
  pattern.lastIndex = 0;
  return pattern;
}

/** How many times the pattern matches in the text. */
export function countMatches(text: string, pattern: RegExp): number {
  return [...text.matchAll(pattern)].length;
}

/** The text with every match replaced; a regular expression may use `$1` and `$&` in the replacement. */
export function replaceText(text: string, pattern: RegExp, spec: FindSpec): string {
  return spec.regex ? text.replace(pattern, spec.replace) : text.replace(pattern, () => spec.replace);
}

const SAMPLE_LENGTH = 120;

const clip = (line: string): string => (line.length > SAMPLE_LENGTH ? `${line.slice(0, SAMPLE_LENGTH)}…` : line);

/** The first line that holds a match, as it is and as it would become. */
export function sampleOf(
  text: string,
  pattern: RegExp,
  spec: FindSpec,
): { readonly before: string; readonly after: string } | undefined {
  const line = text.split('\n').find((candidate) => countMatches(candidate, pattern) > 0);
  return line === undefined ? undefined : { before: clip(line), after: clip(replaceText(line, pattern, spec)) };
}
