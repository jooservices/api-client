import { useState, type ReactNode } from 'react';

export interface FilterBarProps {
  /** `json` takes a JSONPath expression, `xml` an XPath expression; other formats cannot be filtered. */
  readonly kind: 'json' | 'xml' | undefined;
  readonly error: string | undefined;
  readonly active: boolean;
  readonly onApply: (expression: string) => void;
  readonly onClear: () => void;
}

/** The filter of the body: `$.args.foo` for JSON, an XPath for XML and HTML; Clear shows the whole body again. */
export function FilterBar({ kind, error, active, onApply, onClear }: FilterBarProps): ReactNode {
  const [expression, setExpression] = useState('');
  const placeholder = kind === 'xml' ? 'XPath, for example //item/name' : 'JSONPath, for example $.args.foo';
  return (
    <div role="group" aria-label="Filter the body" style={{ display: 'flex', gap: 'var(--space-2)' }}>
      <input
        aria-label="Filter expression"
        placeholder={placeholder}
        disabled={kind === undefined}
        value={expression}
        onChange={(event) => {
          setExpression(event.target.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onApply(expression);
        }}
      />
      <button
        type="button"
        disabled={kind === undefined}
        onClick={() => {
          onApply(expression);
        }}
      >
        Apply filter
      </button>
      <button
        type="button"
        disabled={!active}
        onClick={() => {
          setExpression('');
          onClear();
        }}
      >
        Clear
      </button>
      {error === undefined ? null : <span role="alert">{error}</span>}
    </div>
  );
}
