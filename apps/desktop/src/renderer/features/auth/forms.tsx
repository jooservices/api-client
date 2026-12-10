import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import { SecretField, TextField, type AuthFormProps } from './fields.js';
import { AsapForm, JwtForm } from './token-forms.js';

function BasicForm({ fields, onChange }: AuthFormProps): ReactNode {
  const { t } = useI18n();
  return (
    <>
      <TextField
        label={t('auth.username')}
        value={fields['username'] ?? ''}
        onChange={(username) => {
          onChange({ ...fields, username });
        }}
      />
      <SecretField
        label={t('auth.password')}
        value={fields['password'] ?? ''}
        onChange={(password) => {
          onChange({ ...fields, password });
        }}
      />
    </>
  );
}

function ApiKeyForm({ fields, onChange }: AuthFormProps): ReactNode {
  const { t } = useI18n();
  return (
    <>
      <TextField
        label={t('auth.key')}
        value={fields['key'] ?? ''}
        onChange={(key) => {
          onChange({ ...fields, key });
        }}
      />
      <SecretField
        label={t('auth.value')}
        value={fields['value'] ?? ''}
        onChange={(value) => {
          onChange({ ...fields, value });
        }}
      />
      <label>
        {t('auth.addTo')}
        <select
          value={fields['in'] ?? 'header'}
          onChange={(event) => {
            onChange({ ...fields, in: event.target.value });
          }}
        >
          <option value="header">{t('auth.addToHeader')}</option>
          <option value="query">{t('auth.addToQuery')}</option>
        </select>
      </label>
    </>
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
  apikey: ApiKeyForm,
  asap: AsapForm,
  basic: BasicForm,
  bearer: BearerForm,
  jwt: JwtForm,
};
