export interface JsonProblem {
  readonly message: string;
  /** 1-based position of the first thing that is wrong. */
  readonly line: number;
  readonly column: number;
}

type TokenKind = 'string' | 'literal' | 'punct' | 'comment';

interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  readonly line: number;
  readonly column: number;
}

type Tokens = { readonly tokens: readonly Token[] } | { readonly problem: JsonProblem };

const LITERAL = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)$/;
const WORD = /[A-Za-z0-9+\-._]/;

/** A cursor over the text that knows its line and column. */
class Cursor {
  public index = 0;
  public line = 1;
  public column = 1;

  public constructor(public readonly text: string) {}

  public get done(): boolean {
    return this.index >= this.text.length;
  }

  public peek(offset = 0): string {
    return this.text.charAt(this.index + offset);
  }

  public advance(): string {
    const char = this.text.charAt(this.index);
    this.index += 1;
    if (char === '\n') {
      this.line += 1;
      this.column = 1;
    } else {
      this.column += 1;
    }
    return char;
  }

  /** Consumes characters while the test holds and returns them. */
  public take(test: (char: string) => boolean): string {
    const start = this.index;
    while (!this.done && test(this.peek())) this.advance();
    return this.text.slice(start, this.index);
  }
}

/** The string token including its quotes, or undefined when it is not closed on the same line. */
function readString(cursor: Cursor): string | undefined {
  const start = cursor.index;
  cursor.advance();
  while (!cursor.done && cursor.peek() !== '\n') {
    const char = cursor.advance();
    if (char === '\\') cursor.advance();
    else if (char === '"') return cursor.text.slice(start, cursor.index);
  }
  return undefined;
}

/** A `//` or `/* *\/` comment, or undefined when a block comment is not closed. */
function readComment(cursor: Cursor): string | undefined {
  const start = cursor.index;
  cursor.advance();
  if (cursor.advance() === '/') {
    cursor.take((char) => char !== '\n');
    return cursor.text.slice(start, cursor.index);
  }
  while (!cursor.done) {
    if (cursor.advance() === '*' && cursor.peek() === '/') {
      cursor.advance();
      return cursor.text.slice(start, cursor.index);
    }
  }
  return undefined;
}

/** Reads one token at the cursor, or reports why it cannot be read. */
function scan(cursor: Cursor, allowComments: boolean): Token | JsonProblem {
  const { line, column } = cursor;
  const char = cursor.peek();
  const token = (kind: TokenKind, text: string): Token => ({ kind, text, line, column });
  const problem = (message: string): JsonProblem => ({ message, line, column });
  if (char === '"') {
    const value = readString(cursor);
    return value === undefined ? problem('The string is not closed.') : token('string', value);
  }
  if (char === '/' && (cursor.peek(1) === '/' || cursor.peek(1) === '*')) {
    if (!allowComments) return problem('Comments are not allowed in JSON.');
    const value = readComment(cursor);
    return value === undefined ? problem('The comment is not closed.') : token('comment', value);
  }
  if ('{}[],:'.includes(char)) return token('punct', cursor.advance());
  if (WORD.test(char))
    return token(
      'literal',
      cursor.take((next) => WORD.test(next)),
    );
  return problem(`Unexpected character "${char}".`);
}

function tokenize(text: string, allowComments: boolean): Tokens {
  const cursor = new Cursor(text);
  const tokens: Token[] = [];
  while (!cursor.done) {
    if (/\s/.test(cursor.peek())) {
      cursor.advance();
      continue;
    }
    const next = scan(cursor, allowComments);
    if ('message' in next) return { problem: next };
    tokens.push(next);
  }
  return { tokens };
}

type Frame = 'object' | 'array';
type Expect = 'value' | 'key' | 'colon' | 'after' | 'valueOrEnd' | 'keyOrEnd';

const describe = (token: Token): string => (token.kind === 'string' ? 'a string' : `"${token.text}"`);
const at = (token: Token, message: string): JsonProblem => ({ message, line: token.line, column: token.column });

/** Where the checker is: the open containers and what may come next. */
interface State {
  readonly stack: Frame[];
  expect: Expect;
}

const isValue = (token: Token): boolean => token.kind === 'string' || token.kind === 'literal';

function onValue(token: Token, state: State): JsonProblem | undefined {
  if (isValue(token)) {
    state.expect = 'after';
  } else if (token.text === '{' || token.text === '[') {
    state.stack.push(token.text === '{' ? 'object' : 'array');
    state.expect = token.text === '{' ? 'keyOrEnd' : 'valueOrEnd';
  } else if (state.expect === 'valueOrEnd' && token.text === ']') {
    state.stack.pop();
    state.expect = 'after';
  } else {
    return at(token, `Expected a value but found ${describe(token)}.`);
  }
  return undefined;
}

function onKey(token: Token, state: State): JsonProblem | undefined {
  if (token.kind === 'string') {
    state.expect = 'colon';
  } else if (state.expect === 'keyOrEnd' && token.text === '}') {
    state.stack.pop();
    state.expect = 'after';
  } else {
    return at(token, `Expected a property name but found ${describe(token)}.`);
  }
  return undefined;
}

function onColon(token: Token, state: State): JsonProblem | undefined {
  if (token.text !== ':') return at(token, `Expected ":" but found ${describe(token)}.`);
  state.expect = 'value';
  return undefined;
}

function onAfter(token: Token, state: State): JsonProblem | undefined {
  const top = state.stack.at(-1);
  if (top === undefined) return at(token, `Unexpected ${describe(token)} after the end of the value.`);
  if (token.text === ',') state.expect = top === 'object' ? 'key' : 'value';
  else if ((top === 'object' && token.text === '}') || (top === 'array' && token.text === ']')) state.stack.pop();
  else return at(token, `Expected "," or the end of the ${top} but found ${describe(token)}.`);
  return undefined;
}

const HANDLERS: Readonly<Record<Expect, (token: Token, state: State) => JsonProblem | undefined>> = {
  value: onValue,
  valueOrEnd: onValue,
  key: onKey,
  keyOrEnd: onKey,
  colon: onColon,
  after: onAfter,
};

/**
 * Walks the tokens with an explicit stack, so deeply nested documents do not overflow the call stack.
 * Returns the problem found, or undefined when the tokens form one valid JSON value.
 */
function check(tokens: readonly Token[]): JsonProblem | undefined {
  const state: State = { stack: [], expect: 'value' };
  let last: Token | undefined;
  for (const token of tokens.filter((candidate) => candidate.kind !== 'comment')) {
    last = token;
    if (token.kind === 'literal' && !LITERAL.test(token.text))
      return at(token, `"${token.text}" is not a valid value.`);
    const problem = HANDLERS[state.expect](token, state);
    if (problem !== undefined) return problem;
  }
  if (last === undefined) return { message: 'The body is empty.', line: 1, column: 1 };
  if (state.stack.length > 0 || state.expect !== 'after') return at(last, 'The JSON ends before it is complete.');
  return undefined;
}

/** The first problem of the text, or undefined when it is valid JSON (with comments only when allowed). */
export function validateJson(text: string, allowComments: boolean): JsonProblem | undefined {
  const result = tokenize(text, allowComments);
  return 'problem' in result ? result.problem : check(result.tokens);
}

/** The text without comments, for JSON that is read by a parser that does not accept them; unreadable text is returned as it is. */
export function removeComments(text: string): string {
  const result = tokenize(text, true);
  return 'problem' in result
    ? text
    : result.tokens
        .filter((token) => token.kind !== 'comment')
        .map((token) => token.text)
        .join(' ');
}

const INDENT = '  ';
const isOpener = (text: string | undefined): boolean => text === '{' || text === '[';
const isCloser = (text: string | undefined): boolean => text === '}' || text === ']';

/** Writes tokens as indented lines. */
class Printer {
  public out = '';
  private depth = 0;
  private lineStart = true;
  private readonly indented: boolean[] = [];

  public write(value: string): void {
    this.out += (this.lineStart ? INDENT.repeat(this.depth) : '') + value;
    this.lineStart = false;
  }

  public newline(): void {
    this.out += '\n';
    this.lineStart = true;
  }

  /** A comment: a `//` comment that follows a value on its line stays there, any other starts its own line. */
  public comment(token: Token, previous: Token | undefined): void {
    const trailing = !this.lineStart && previous?.line === token.line && token.text.startsWith('//');
    if (trailing) this.out += ' ';
    else if (!this.lineStart) this.newline();
    this.write(token.text);
    this.newline();
  }

  /** An opening bracket; an empty container stays on one line. */
  public open(token: Token, empty: boolean): void {
    this.write(token.text);
    this.indented.push(!empty);
    if (empty) return;
    this.depth += 1;
    this.newline();
  }

  public close(token: Token): void {
    if (this.indented.pop() === true) {
      this.depth -= 1;
      if (!this.lineStart) this.newline();
    }
    this.write(token.text);
  }
}

/** Re-indents valid JSON with two spaces; a comment keeps its line when it follows a value on that line. */
export function beautifyJson(text: string, allowComments: boolean): { text: string } | { problem: JsonProblem } {
  const result = tokenize(text, allowComments);
  if ('problem' in result) return { problem: result.problem };
  const invalid = check(result.tokens);
  if (invalid !== undefined) return { problem: invalid };
  const { tokens } = result;
  const printer = new Printer();
  tokens.forEach((token, index) => {
    const next = tokens.slice(index + 1).find((candidate) => candidate.kind !== 'comment');
    if (token.kind === 'comment') printer.comment(token, tokens[index - 1]);
    else if (isOpener(token.text)) printer.open(token, isCloser(next?.text) && tokens[index + 1] === next);
    else if (isCloser(token.text)) printer.close(token);
    else if (token.text === ',') {
      printer.write(token.text);
      printer.newline();
    } else printer.write(token.text === ':' ? ': ' : token.text);
  });
  return { text: printer.out };
}
