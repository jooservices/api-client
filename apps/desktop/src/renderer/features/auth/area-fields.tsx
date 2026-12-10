import { useI18n } from '@api-client/ui';
import { useState, type CSSProperties, type ReactNode } from 'react';

/** A choice of a form: the value is the one of the option that is picked. */
export function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
}): ReactNode {
  return (
    <label>
      {label}
      <select
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The text of a secret area shows as dots; a browser engine feature that has no typed property yet. */
const MASKED: CSSProperties = { WebkitTextSecurity: 'disc' } as CSSProperties;

/** A text of several lines (a JSON text or a key); a secret one shows as dots until it is revealed. */
export function AreaField({
  label,
  value,
  secret,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly secret: boolean;
  readonly onChange: (value: string) => void;
}): ReactNode {
  const { t } = useI18n();
  const [revealed, setRevealed] = useState(false);
  return (
    <div>
      <label>
        {label}
        <textarea
          rows={4}
          autoComplete="off"
          spellCheck={false}
          data-masked={secret && !revealed}
          style={secret && !revealed ? MASKED : undefined}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      </label>
      {secret ? (
        <button
          type="button"
          aria-pressed={revealed}
          onClick={() => {
            setRevealed(!revealed);
          }}
        >
          {revealed ? t('auth.hideField', { label }) : t('auth.revealField', { label })}
        </button>
      ) : null}
    </div>
  );
}
