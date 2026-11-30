export type ElementKind = 'collection' | 'folder' | 'request';

/** The fields a search can look in; names, descriptions and URLs always, the others when asked for. */
export type SearchField = 'name' | 'description' | 'url' | 'headers' | 'body' | 'scripts';

export interface SearchOptions {
  readonly bodies: boolean;
  readonly headers: boolean;
  readonly scripts: boolean;
}

export const DEFAULT_OPTIONS: SearchOptions = { bodies: false, headers: false, scripts: false };

export interface Term {
  readonly text: string;
  readonly phrase: boolean;
}

export interface ParsedQuery {
  /** `command` when the text starts with `>`: the command palette answers it, not the search. */
  readonly mode: 'search' | 'command';
  /** The text without the `>` prefix and the `type:` filters. */
  readonly text: string;
  /** Words (prefix match) and quoted phrases (exact), at most `MAX_TERMS`. */
  readonly terms: readonly Term[];
  /** Empty means every kind. */
  readonly kinds: readonly ElementKind[];
}

export const MAX_TERMS = 12;

const KIND_NAMES: Readonly<Record<string, ElementKind>> = {
  collection: 'collection',
  folder: 'folder',
  request: 'request',
};

interface Token {
  readonly text: string;
  readonly quoted: boolean;
}

/** Splits on blanks but keeps a quoted phrase together (an unterminated quote runs to the end). */
function tokens(text: string): Token[] {
  return [...text.matchAll(/"([^"]*)"?|(\S+)/g)].flatMap((match) => {
    const quoted = match[1] !== undefined;
    const value = String(match[1] ?? match[2]).trim();
    return value === '' ? [] : [{ text: value, quoted }];
  });
}

function filterKind(word: string): ElementKind | undefined {
  const match = /^(?:type|kind):(\w+)$/i.exec(word);
  return match?.[1] === undefined ? undefined : KIND_NAMES[match[1].toLowerCase()];
}

/**
 * Reads what the user typed into the search box: a `>` prefix means a command, `type:request` (or collection, folder)
 * narrows the kind, quoted text is a phrase and every other word is matched as a prefix.
 */
export function parseSearchQuery(raw: string): ParsedQuery {
  const trimmed = raw.trim();
  if (trimmed.startsWith('>')) return { mode: 'command', text: trimmed.slice(1).trim(), terms: [], kinds: [] };
  const kinds: ElementKind[] = [];
  const terms: Term[] = [];
  for (const token of tokens(trimmed)) {
    const kind = token.quoted ? undefined : filterKind(token.text);
    if (kind !== undefined) {
      if (!kinds.includes(kind)) kinds.push(kind);
    } else if (terms.length < MAX_TERMS) {
      terms.push({ text: token.text, phrase: token.quoted });
    }
  }
  return { mode: 'search', text: terms.map((term) => term.text).join(' '), terms, kinds };
}

/** The fields to look in for the options. */
export function fieldsFor(options: SearchOptions): readonly SearchField[] {
  return [
    'name',
    'description',
    'url',
    ...(options.headers ? (['headers'] as const) : []),
    ...(options.bodies ? (['body'] as const) : []),
    ...(options.scripts ? (['scripts'] as const) : []),
  ];
}

const quote = (text: string): string => `"${text.replaceAll('"', '""')}"`;

/** The FTS5 match expression for the terms in the fields; empty when there is nothing to look for. */
export function matchExpression(terms: readonly Term[], fields: readonly SearchField[]): string {
  if (terms.length === 0) return '';
  const body = terms.map((term) => (term.phrase ? quote(term.text) : `${quote(term.text)}*`)).join(' AND ');
  return `{${fields.join(' ')}} : (${body})`;
}
