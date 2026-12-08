import { useI18n } from '@api-client/ui';
import type { ReactNode } from 'react';
import type { AuthConfigView, AuthTypeView, EffectiveAuthView } from './api.js';
import { AUTH_FORMS } from './forms.js';

export interface AuthPanelProps {
  readonly types: readonly AuthTypeView[];
  readonly config: AuthConfigView;
  /** Requests and folders may inherit; a collection is the top of the chain. */
  readonly allowInherit: boolean;
  /** What an element that inherits would use; shown to say which parent provides it. */
  readonly effective?: EffectiveAuthView | undefined;
  readonly problem?: string | undefined;
  readonly onChange: (config: AuthConfigView) => void;
  readonly onEditInParent?: ((id: string) => void) | undefined;
}

function Inherited({
  effective,
  onEditInParent,
}: {
  readonly effective: EffectiveAuthView | undefined;
  readonly onEditInParent: ((id: string) => void) | undefined;
}): ReactNode {
  const { t } = useI18n();
  const provider = effective?.provider;
  if (provider === undefined) return <p>{t('auth.noProvider')}</p>;
  return (
    <p>
      {t('auth.inheritsFrom', { kind: provider.kind, name: provider.name })}{' '}
      <button
        type="button"
        onClick={() => {
          onEditInParent?.(provider.id);
        }}
      >
        {t('auth.editInParent')}
      </button>
    </p>
  );
}

/** The Authorization tab: the Auth Type dropdown with help, and the form of the chosen type. */
export function AuthPanel({
  types,
  config,
  allowInherit,
  effective,
  problem,
  onChange,
  onEditInParent,
}: AuthPanelProps): ReactNode {
  const { t } = useI18n();
  const shown = types.filter((type) => allowInherit || type.inheritOnly !== true);
  const info = shown.find((type) => type.id === config.type);
  const Form = AUTH_FORMS[config.type];
  return (
    <div>
      <label>
        {t('auth.type')}
        <select
          value={config.type}
          onChange={(event) => {
            onChange({ type: event.target.value, fields: {} });
          }}
        >
          {shown.map((type) => (
            <option key={type.id} value={type.id} disabled={!type.available}>
              {type.available ? type.label : t('auth.notAvailable', { label: type.label })}
            </option>
          ))}
        </select>
      </label>
      {info === undefined ? null : (
        <p>
          {info.help}{' '}
          <a href={info.helpUrl} target="_blank" rel="noreferrer">
            {t('auth.learnMore')}
          </a>
        </p>
      )}
      {config.type === 'inherit' ? <Inherited effective={effective} onEditInParent={onEditInParent} /> : null}
      {config.type === 'none' ? <p>{t('auth.none')}</p> : null}
      {Form === undefined ? null : (
        <Form
          fields={config.fields}
          onChange={(fields) => {
            onChange({ type: config.type, fields });
          }}
        />
      )}
      {problem === undefined || problem === '' ? null : <p role="alert">{problem}</p>}
    </div>
  );
}
