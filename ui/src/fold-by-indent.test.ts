import { describe, expect, it } from 'vitest';
import { foldRangeAt, MAX_FOLD_LINES, type LineSource } from './fold-by-indent.js';

/** A document of lines, with the character offset where each line ends. */
function source(lines: readonly string[]): LineSource {
  const ends: number[] = [];
  let offset = 0;
  for (const text of lines) {
    offset += text.length;
    ends.push(offset);
    offset += 1;
  }
  return {
    lines: lines.length,
    line: (number) => ({ text: lines[number - 1] ?? '', to: ends[number - 1] ?? 0 }),
  };
}

describe('folding by indentation', () => {
  const json = ['{', '  "a": [', '    1,', '    2', '  ],', '  "b": 1', '}'];

  it('Given an opening line, when its block is looked up, then it runs to the last deeper line and the closing line stays visible', () => {
    const doc = source(json);
    expect(foldRangeAt(doc, 2)).toEqual({ from: doc.line(2).to, to: doc.line(4).to });
    expect(foldRangeAt(doc, 1)).toEqual({ from: 1, to: doc.line(6).to });
  });

  it('Given a line with nothing deeper after it, or a blank line, or the last line, when looked up, then there is no fold', () => {
    const doc = source(json);
    expect(foldRangeAt(doc, 3)).toBeNull();
    expect(foldRangeAt(source(['a', '', 'b']), 2)).toBeNull();
    expect(foldRangeAt(doc, 7)).toBeNull();
  });

  it('Given blank lines inside a block, when looked up, then they belong to the block', () => {
    const doc = source(['{', '  a', '', '  b', '}']);
    expect(foldRangeAt(doc, 1)).toEqual({ from: 1, to: doc.line(4).to });
  });

  it('Given a block longer than the scan limit, when looked up, then it is folded up to the limit', () => {
    const lines = ['{', ...Array.from({ length: MAX_FOLD_LINES + 50 }, () => '  x'), '}'];
    const doc = source(lines);
    expect(foldRangeAt(doc, 1)?.to).toBe(doc.line(1 + MAX_FOLD_LINES).to);
  });
});
