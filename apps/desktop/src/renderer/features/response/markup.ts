const TOKEN = /<[^>]+>|[^<]+/g;
const OPENING = /^<[^/!?][^>]*[^/]>$|^<[^/!?]>$/;

interface Line {
  readonly text: string;
  readonly depth: number;
}

const at = (tokens: readonly string[], index: number): string => tokens[index] ?? '';
const isClosing = (token: string): boolean => token.startsWith('</');
const isOpening = (token: string): boolean => OPENING.test(token);

/** An element that holds only text stays on one line: `<a>`, the text and `</a>` are three tokens. */
const holdsOnlyText = (opening: string, middle: string, closing: string): boolean =>
  isOpening(opening) && middle !== '' && !middle.startsWith('<') && isClosing(closing);

/**
 * Indents XML and HTML text by its tags. It works on the text only (no DOM), so it also runs in a worker.
 */
export function prettyMarkup(text: string): string {
  const tokens = (text.match(TOKEN) ?? []).map((token) => token.trim()).filter((token) => token !== '');
  const lines: Line[] = [];
  let depth = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = at(tokens, index);
    const text3 = [token, at(tokens, index + 1), at(tokens, index + 2)] as const;
    if (holdsOnlyText(...text3)) {
      lines.push({ text: text3.join(''), depth });
      index += 2;
      continue;
    }
    if (isClosing(token)) depth = Math.max(0, depth - 1);
    lines.push({ text: token, depth });
    if (isOpening(token)) depth += 1;
  }
  return lines.map((line) => `${'  '.repeat(line.depth)}${line.text}`).join('\n');
}
