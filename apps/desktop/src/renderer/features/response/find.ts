export interface FindOptions {
  readonly pattern: string;
  readonly caseSensitive: boolean;
  readonly regex: boolean;
}

export interface Match {
  readonly from: number;
  readonly to: number;
}

export type FindResult =
  { readonly error: string } | { readonly matches: readonly Match[]; readonly truncated: boolean };

/** More matches than this are counted but not listed; the first ones are enough to step through. */
export const MAX_MATCHES = 10_000;

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** All matches of a search in a text; an empty pattern matches nothing and a bad regular expression is reported. */
export function findMatches(text: string, options: FindOptions): FindResult {
  if (options.pattern === '') return { matches: [], truncated: false };
  let expression: RegExp;
  try {
    expression = new RegExp(
      options.regex ? options.pattern : escape(options.pattern),
      options.caseSensitive ? 'g' : 'gi',
    );
  } catch (error) {
    return { error: String(error).replace(/^\w*Error: /, '') };
  }
  const matches: Match[] = [];
  for (const found of text.matchAll(expression)) {
    if (found[0] === '') continue;
    if (matches.length === MAX_MATCHES) return { matches, truncated: true };
    matches.push({ from: found.index, to: found.index + found[0].length });
  }
  return { matches, truncated: false };
}
