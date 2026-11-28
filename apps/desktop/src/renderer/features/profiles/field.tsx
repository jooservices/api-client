import type { ReactNode } from 'react';

/** A labelled text input whose error, when there is one, is announced and linked to the input. */
export function Field(props: {
  readonly id: string;
  readonly label: string;
  readonly type?: string;
  readonly value: string;
  readonly error: string | undefined;
  readonly onChange: (value: string) => void;
}): ReactNode {
  return (
    <div style={{ display: 'grid', gap: 'var(--space-1)' }}>
      <label htmlFor={props.id}>{props.label}</label>
      <input
        id={props.id}
        type={props.type ?? 'text'}
        value={props.value}
        aria-invalid={props.error !== undefined}
        aria-describedby={props.error === undefined ? undefined : `${props.id}-error`}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
      />
      {props.error === undefined ? null : (
        <span id={`${props.id}-error`} role="alert">
          {props.error}
        </span>
      )}
    </div>
  );
}
