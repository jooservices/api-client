export class CurlSyntaxError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = 'CurlSyntaxError';
  }
}

export type QuotingStyle = 'bash' | 'cmd';

/** Windows CMD commands copied from a browser end lines with `^` and escape quotes as `^"`. */
export function detectStyle(text: string): QuotingStyle {
  return /\^"|\^\r?\n|\^$/m.test(text) ? 'cmd' : 'bash';
}

const WHITESPACE = /\s/;

/** Removes the CMD escape character: `^x` is `x`, and `^` before a line break joins the lines. */
function unescapeCarets(text: string): string {
  return text.replace(/\^(\r?\n|[\s\S]?)/g, (_match, next: string) => (/^\r?\n$/.test(next) ? '' : next));
}

interface Reader {
  readonly text: string;
  index: number;
}

const ANSI_SIMPLE: Readonly<Record<string, string>> = {
  n: '\n',
  r: '\r',
  t: '\t',
  a: '\u0007',
  b: '\b',
  f: '\f',
  v: '\v',
  e: '\u001b',
  '\\': '\\',
  "'": "'",
  '"': '"',
};

function readHex(reader: Reader, length: number): string {
  const digits = reader.text.slice(reader.index, reader.index + length).replace(/[^0-9a-fA-F][\s\S]*$/, '');
  reader.index += digits.length;
  return digits === '' ? '' : String.fromCodePoint(parseInt(digits, 16));
}

function readOctal(reader: Reader, first: string): string {
  const digits = reader.text.slice(reader.index, reader.index + 2).replace(/[^0-7][\s\S]*$/, '');
  reader.index += digits.length;
  return String.fromCharCode(parseInt(first + digits, 8));
}

const HEX_LENGTH: Readonly<Record<string, number>> = { x: 2, u: 4, U: 8 };

/** One escape of a `$'...'` string; the reader is just after the backslash. */
function readAnsiEscape(reader: Reader): string {
  const code = reader.text.charAt(reader.index);
  reader.index += 1;
  const simple = ANSI_SIMPLE[code];
  if (simple !== undefined) return simple;
  const hexLength = HEX_LENGTH[code];
  if (hexLength !== undefined) return readHex(reader, hexLength);
  return /[0-7]/.test(code) ? readOctal(reader, code) : `\\${code}`;
}

/** Text up to the closing quote; `escape` says how a backslash inside it works. */
function readQuoted(reader: Reader, quote: string, escape: (reader: Reader) => string): string {
  let value = '';
  while (reader.index < reader.text.length) {
    const char = reader.text.charAt(reader.index);
    reader.index += 1;
    if (char === quote) return value;
    value += char === '\\' ? escape(reader) : char;
  }
  throw new CurlSyntaxError('A quote is not closed.');
}

/** In a Bash double-quoted string a backslash only escapes `$`, a backtick, `"`, `\` and a line break. */
function readBashDoubleEscape(reader: Reader): string {
  const next = reader.text.charAt(reader.index);
  if (next === '\n') {
    reader.index += 1;
    return '';
  }
  if (next !== '' && '$`"\\'.includes(next)) {
    reader.index += 1;
    return next;
  }
  return '\\';
}

/** A backslash outside quotes: it escapes the next character; null for a line break, which joins the lines. */
function readBackslash(reader: Reader): string | null {
  const next = reader.text.charAt(reader.index);
  reader.index += 1;
  if (next === '\r' && reader.text.charAt(reader.index) === '\n') {
    reader.index += 1;
    return null;
  }
  return next === '\n' ? null : next;
}

/** What a quote or escape at the reader adds to the word: undefined for a plain char, null for nothing at all. */
function readSpecial(reader: Reader, char: string): string | null | undefined {
  if (char === '\\') return readBackslash(reader);
  if (char === "'") return readQuoted(reader, "'", () => '\\');
  if (char === '"') return readQuoted(reader, '"', readBashDoubleEscape);
  if (char === '$' && reader.text.charAt(reader.index) === "'") {
    reader.index += 1;
    return readQuoted(reader, "'", readAnsiEscape);
  }
  return undefined;
}

/** The words found so far and the one being written; a word that is written empty (`''`) still counts. */
class Words {
  public readonly list: string[] = [];
  private word: string | undefined;

  public add(text: string): void {
    this.word = (this.word ?? '') + text;
  }

  /** Starts a word without adding text, as an empty pair of quotes does. */
  public open(): void {
    this.word ??= '';
  }

  public end(): string[] {
    if (this.word !== undefined) this.list.push(this.word);
    this.word = undefined;
    return this.list;
  }
}

/** Bash words: single quotes are literal, double quotes allow a few escapes, `$'...'` reads C escapes. */
function tokenizeBash(text: string): string[] {
  const reader: Reader = { text, index: 0 };
  const words = new Words();
  while (reader.index < text.length) {
    const char = text.charAt(reader.index);
    reader.index += 1;
    if (WHITESPACE.test(char)) {
      words.end();
      continue;
    }
    const piece = readSpecial(reader, char);
    if (piece !== null) words.add(piece ?? char);
  }
  return words.end();
}

/** Windows CMD words: only double quotes quote; `\"` is a literal quote inside and outside them. */
function tokenizeWindows(text: string): string[] {
  const words = new Words();
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (char === '\\' && text.charAt(index + 1) === '"') {
      words.add('"');
      index += 1;
    } else if (char === '"') {
      quoted = !quoted;
      words.open();
    } else if (!quoted && WHITESPACE.test(char)) {
      words.end();
    } else {
      words.add(char);
    }
  }
  if (quoted) throw new CurlSyntaxError('A quote is not closed.');
  return words.end();
}

/** The words of a command line written for Bash or for Windows CMD (the style is detected). */
export function tokenize(text: string): string[] {
  return detectStyle(text) === 'cmd' ? tokenizeWindows(unescapeCarets(text)) : tokenizeBash(text);
}
