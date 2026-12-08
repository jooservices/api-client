import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';

export interface AuthFormProps {
  readonly fields: Readonly<Record<string, string>>;
  readonly onChange: (fields: Record<string, string>) => void;
}

/** A secret field: masked, with a toggle that shows the value. Variables and vault references are written as text. */
function SecretField({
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

function BearerForm({ fields, onChange }: AuthFormProps): ReactNode {
  const { t } = useI18n();
  return (
    <SecretField
      label={t('auth.token')}
      value={fields['token'] ?? ''}
      onChange={(token) => {
        onChange({ ...fields, token });
      }}
    />
  );
}

/** The form of each authorization type that has fields; the stories of the other types register theirs here. */
export const AUTH_FORMS: Readonly<Record<string, (props: AuthFormProps) => ReactNode>> = {
  bearer: BearerForm,
};
