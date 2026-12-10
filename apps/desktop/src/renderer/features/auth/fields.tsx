import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

/** What the form of an authorization type gets: the values of its fields and how to report a change. */
export interface AuthFormProps {
  readonly fields: Readonly<Record<string, string>>;
  readonly onChange: (fields: Record<string, string>) => void;
}

/** A secret field: masked, with a toggle that shows the value. Variables and vault references are written as text. */
export function SecretField({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactNode {
  const { t } = useI18n();
  const [revealed, setRevealed] = useState(false);
  return (
    <div>
      <label>
        {label}
        <input
          type={revealed ? 'text' : 'password'}
          autoComplete="off"
          spellCheck={false}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        aria-pressed={revealed}
        onClick={() => {
          setRevealed(!revealed);
        }}
      >
        {revealed ? t('auth.hideField', { label }) : t('auth.revealField', { label })}
      </button>
    </div>
  );
}

/** A plain field of an authorization form. */
export function TextField({
  label,
  value,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactNode {
  return (
    <label>
      {label}
      <input
        type="text"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
    </label>
  );
}
