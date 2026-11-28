import { foldService } from '@codemirror/language';
import type { Extension } from '@codemirror/state';

/** Texts longer than this are not parsed by a language: parsing far ahead of the viewport stalls scrolling. */
export const LARGE_TEXT_CHARS = 1_000_000;

/** Lines scanned when looking for the end of a foldable block; a block longer than this is not offered for folding. */
export const MAX_FOLD_LINES = 2000;

export interface LineSource {
  readonly lines: number;
  line(number: number): { readonly text: string; readonly to: number };
}

const indentOf = (text: string): number => text.length - text.trimStart().length;

/**
 * The foldable range that starts at a line: the lines after it that are indented deeper, so the closing bracket or tag
 * (at the same indentation) stays visible. Works on pretty printed JSON and markup without any parsing.
 */
export function foldRangeAt(doc: LineSource, lineNumber: number): { from: number; to: number } | null {
  const start = doc.line(lineNumber);
  if (start.text.trim() === '') return null;
  const indent = indentOf(start.text);
  let last = lineNumber;
  const limit = Math.min(doc.lines, lineNumber + MAX_FOLD_LINES);
  for (let number = lineNumber + 1; number <= limit; number += 1) {
    const { text } = doc.line(number);
    if (text.trim() !== '' && indentOf(text) <= indent) break;
    last = number;
  }
  return last > lineNumber ? { from: start.to, to: doc.line(last).to } : null;
}

/** Folding by indentation for large texts. */
export const foldByIndent: Extension = foldService.of((state, lineStart) =>
  foldRangeAt(state.doc, state.doc.lineAt(lineStart).number),
);
