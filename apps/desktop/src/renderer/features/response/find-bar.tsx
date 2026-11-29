import { useI18n } from '@api-client/ui';
import { useMemo, useState, type ReactNode } from 'react';
import { findMatches, type FindResult, type Match } from './find.js';

export interface FindBarProps {
  readonly text: string;
  /** Called with the match to show, or undefined when there is none. */
  readonly onReveal: (match: Match | undefined) => void;
}

function matchStatus(
  result: FindResult,
  pattern: string,
  index: number,
  t: (key: string, params?: Readonly<Record<string, string | number>>) => string,
  formatNumber: (n: number) => string,
): string {
  if ('error' in result) return result.error;
  if (pattern === '') return '';
  const current = result.matches.length === 0 ? formatNumber(0) : formatNumber(index + 1);
  const total = `${formatNumber(result.matches.length)}${result.truncated ? '+' : ''}`;
  return t('find.ofTotal', { current, total });
}

/** Search in the body with case and regular expression options; it scans the text itself, so it is fast on large bodies. */
export function FindBar({ text, onReveal }: FindBarProps): ReactNode {
  const { t, formatNumber } = useI18n();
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
    <div role="search" aria-label={t('find.searchBody')} style={{ display: 'flex', gap: 'var(--space-2)' }}>
      <input
        aria-label={t('find.label')}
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
        {t('find.matchCase')}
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
        {t('find.regex')}
      </label>
      <button
        type="button"
        aria-label={t('find.previous')}
        onClick={() => {
          step(-1);
        }}
      >
        ↑
      </button>
      <button
        type="button"
        aria-label={t('find.next')}
        onClick={() => {
          step(1);
        }}
      >
        ↓
      </button>
      <span aria-live="polite">{matchStatus(result, pattern, index, t, formatNumber)}</span>
    </div>
  );
}
