import { useMemo, useState, type ReactNode } from 'react';
import { findMatches, type Match } from './find.js';

export interface FindBarProps {
  readonly text: string;
  /** Called with the match to show, or undefined when there is none. */
  readonly onReveal: (match: Match | undefined) => void;
}

/** Search in the body with case and regular expression options; it scans the text itself, so it is fast on large bodies. */
export function FindBar({ text, onReveal }: FindBarProps): ReactNode {
  const [pattern, setPattern] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regex, setRegex] = useState(false);
  const [index, setIndex] = useState(0);
  const result = useMemo(
    () => findMatches(text, { pattern, caseSensitive, regex }),
    [text, pattern, caseSensitive, regex],
  );
  const matches = 'matches' in result ? result.matches : [];
  const reveal = (next: number, list: readonly Match[]): void => {
    setIndex(next);
    onReveal(list[next]);
  };
  const edit = (change: () => void): void => {
    change();
    setIndex(0);
    onReveal(undefined);
  };
  const step = (delta: number): void => {
    if (matches.length > 0) reveal((index + delta + matches.length) % matches.length, matches);
  };
  return (
    <div role="search" aria-label="Search in the body" style={{ display: 'flex', gap: 'var(--space-2)' }}>
      <input
        aria-label="Find"
        value={pattern}
        onChange={(event) => {
          edit(() => {
            setPattern(event.target.value);
          });
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') step(event.shiftKey ? -1 : 1);
        }}
      />
      <label>
        <input
          type="checkbox"
          checked={caseSensitive}
          onChange={(event) => {
            edit(() => {
              setCaseSensitive(event.target.checked);
            });
          }}
        />
        Match case
      </label>
      <label>
        <input
          type="checkbox"
          checked={regex}
          onChange={(event) => {
            edit(() => {
              setRegex(event.target.checked);
            });
          }}
        />
        Regular expression
      </label>
      <button
        type="button"
        aria-label="Previous match"
        onClick={() => {
          step(-1);
        }}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label="Next match"
        onClick={() => {
          step(1);
        }}
      >
        ↓
      </button>
      <span aria-live="polite">
        {'error' in result
          ? result.error
          : pattern === ''
            ? ''
            : `${matches.length === 0 ? '0' : String(index + 1)} of ${String(matches.length)}${result.truncated ? '+' : ''}`}
      </span>
    </div>
  );
}
