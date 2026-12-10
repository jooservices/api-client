import { useI18n } from '@api-client/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AuthApi } from './api.js';
import { useAuth } from './context.js';
import { AreaField, SelectField } from './area-fields.js';
import { SecretField, TextField, type AuthFormProps } from './fields.js';

/** The algorithms of JWT Bearer; the first three sign with a secret, the others with a private key. */
const JWT_ALGORITHMS = [
  'HS256',
  'HS384',
  'HS512',
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'PS384',
  'PS512',
  'ES256',
  'ES384',
  'ES512',
] as const;

/** The algorithms of ASAP: private key only. */
const ASAP_ALGORITHMS = JWT_ALGORITHMS.slice(3);

const asOptions = (values: readonly string[]): { value: string; label: string }[] =>
  values.map((value) => ({ value, label: value }));

/**
 * The private key: its text, and a button that reads it from a file through the main process. The answer is applied
 * through the latest change callback (the person may have edited another field meanwhile), dropped when the form is
 * gone, and a file that cannot be read leaves the key as it was and says so.
 */
function KeyField({
  value,
  onChange,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
}): ReactNode {
  const { t } = useI18n();
  const env = useAuth();
  const [failed, setFailed] = useState(false);
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  }, [onChange]);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const choose = (api: AuthApi): void => {
    setFailed(false);
    api.chooseKeyFile().then(
      (text) => {
        if (mounted.current && text !== undefined) latest.current(text);
      },
      () => {
        if (mounted.current) setFailed(true);
      },
    );
  };
  return (
    <>
      <AreaField label={t('auth.privateKey')} value={value} secret onChange={onChange} />
      {env === undefined ? null : (
        <button
          type="button"
          onClick={() => {
            choose(env.api);
          }}
        >
          {t('auth.chooseKeyFile')}
        </button>
      )}
      {failed ? <p role="alert">{t('auth.keyFileFailed')}</p> : null}
    </>
  );
}

/** A function that reports a change of one field, for the fields of a form. */
const setter =
  ({ fields, onChange }: AuthFormProps, name: string) =>
  (value: string): void => {
    onChange({ ...fields, [name]: value });
  };

/** The secret of the HS algorithms, with the box that says it is written in Base64. */
function JwtSecret(props: AuthFormProps): ReactNode {
  const { t } = useI18n();
  const { fields, onChange } = props;
  return (
    <>
      <SecretField label={t('auth.secret')} value={fields['secret'] ?? ''} onChange={setter(props, 'secret')} />
      <label>
        <input
          type="checkbox"
          checked={fields['isSecretBase64Encoded'] === 'true'}
          onChange={(event) => {
            onChange({ ...fields, isSecretBase64Encoded: event.target.checked ? 'true' : 'false' });
          }}
        />
        {t('auth.secretBase64')}
      </label>
    </>
  );
}

/** Where the token goes: the header with its prefix, or a query parameter with its name. */
function JwtPlacement(props: AuthFormProps): ReactNode {
  const { t } = useI18n();
  const { fields } = props;
  const place = fields['addTokenTo'] ?? 'header';
  return (
    <>
      <SelectField
        label={t('auth.addTokenTo')}
        value={place}
        options={[
          { value: 'header', label: t('auth.addToRequestHeader') },
          { value: 'queryParam', label: t('auth.addToQuery') },
        ]}
        onChange={setter(props, 'addTokenTo')}
      />
      {place === 'header' ? (
        <TextField
          label={t('auth.headerPrefix')}
          value={fields['headerPrefix'] ?? 'Bearer'}
          onChange={setter(props, 'headerPrefix')}
        />
      ) : (
        <TextField
          label={t('auth.queryParamKey')}
          value={fields['queryParamKey'] ?? 'token'}
          onChange={setter(props, 'queryParamKey')}
        />
      )}
    </>
  );
}

/** JWT Bearer: the algorithm decides whether the secret or the private key is asked for. */
export function JwtForm(props: AuthFormProps): ReactNode {
  const { t } = useI18n();
  const { fields } = props;
  const algorithm = fields['algorithm'] ?? 'HS256';
  return (
    <>
      <SelectField
        label={t('auth.algorithm')}
        value={algorithm}
        options={asOptions(JWT_ALGORITHMS)}
        onChange={setter(props, 'algorithm')}
      />
      {algorithm.startsWith('HS') ? (
        <JwtSecret {...props} />
      ) : (
        <KeyField value={fields['privateKey'] ?? ''} onChange={setter(props, 'privateKey')} />
      )}
      <AreaField
        label={t('auth.jwtHeaders')}
        value={fields['header'] ?? ''}
        secret={false}
        onChange={setter(props, 'header')}
      />
      <AreaField
        label={t('auth.payload')}
        value={fields['payload'] ?? ''}
        secret={false}
        onChange={setter(props, 'payload')}
      />
      <JwtPlacement {...props} />
    </>
  );
}

/** ASAP: the claims of the token, the key that signs it and how long it lives. */
export function AsapForm(props: AuthFormProps): ReactNode {
  const { t } = useI18n();
  const { fields } = props;
  const set = (name: string) => setter(props, name);
  return (
    <>
      <SelectField
        label={t('auth.algorithm')}
        value={fields['alg'] ?? 'RS256'}
        options={asOptions(ASAP_ALGORITHMS)}
        onChange={set('alg')}
      />
      <TextField label={t('auth.issuer')} value={fields['iss'] ?? ''} onChange={set('iss')} />
      <TextField label={t('auth.audience')} value={fields['aud'] ?? ''} onChange={set('aud')} />
      <TextField label={t('auth.keyId')} value={fields['kid'] ?? ''} onChange={set('kid')} />
      <KeyField value={fields['privateKey'] ?? ''} onChange={set('privateKey')} />
      <TextField label={t('auth.subject')} value={fields['sub'] ?? ''} onChange={set('sub')} />
      <AreaField
        label={t('auth.additionalClaims')}
        value={fields['claims'] ?? ''}
        secret={false}
        onChange={set('claims')}
      />
      <TextField label={t('auth.expiry')} value={fields['exp'] ?? ''} onChange={set('exp')} />
    </>
  );
}
