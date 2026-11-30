import { referencesIn } from '@api-client/variables';
import { Dialog, useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { Overview, VariableInfo } from './api.js';

/** The variables the texts use that exist but have no value; undefined names are shown under the URL instead. */
export function emptyVariables(texts: readonly string[], overview: Overview | undefined): VariableInfo[] {
  const byName = new Map((overview?.effective ?? []).map((info) => [info.name, info]));
  return referencesIn(texts).flatMap((name) => {
    const info = byName.get(name);
    return info?.state === 'empty' ? [info] : [];
  });
}

export interface EmptyVariablesDialogProps {
  readonly names: readonly VariableInfo[];
  readonly onSetValue: (name: string, value: string) => Promise<boolean>;
  readonly onSendAnyway: () => void;
  readonly onCancel: () => void;
}

function Row({
  info,
  onSetValue,
}: {
  readonly info: VariableInfo;
  readonly onSetValue: EmptyVariablesDialogProps['onSetValue'];
}): ReactNode {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  return (
    <li>
      <strong>{`{{${info.name}}}`}</strong>
      <input
        aria-label={t('variables.valueOfAria', { name: info.name })}
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
        }}
      />
      <button
        type="button"
        aria-label={t('variables.setAria', { name: info.name })}
        disabled={value === ''}
        onClick={() => {
          void onSetValue(info.name, value);
        }}
      >
        {t('variables.setValue')}
      </button>
    </li>
  );
}

/** Before sending: the variables without a value, each with a place to set it, and the choice to send anyway. */
export function EmptyVariablesDialog({
  names,
  onSetValue,
  onSendAnyway,
  onCancel,
}: EmptyVariablesDialogProps): ReactNode {
  const { t } = useI18n();
  return (
    <Dialog title={t('variables.emptyDialogTitle')} onEscape={onCancel}>
      <p>{t('variables.emptyDialogBody')}</p>
      <ul>
        {names.map((info) => (
          <Row key={info.name} info={info} onSetValue={onSetValue} />
        ))}
      </ul>
      <button type="button" onClick={onSendAnyway}>
        {t('variables.sendAnyway')}
      </button>
      <button type="button" data-autofocus onClick={onCancel}>
        {t('action.cancel')}
      </button>
    </Dialog>
  );
}
