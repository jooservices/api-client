import { useI18n } from '@api-client/ui';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import type { EnvironmentsApi, EnvironmentView, Pin, VariableRow } from './api.js';
import { PinChanged } from './pin-context.js';
import { VariablesTable } from './variables-table.js';

export interface CollectionVariablesProps {
  readonly api: EnvironmentsApi;
  readonly workspaceId: string;
  readonly collectionId: string;
}

/** The Variables tab of a collection: its variables in the shared table and the environment pinned to it. */
export function CollectionVariables({ api, workspaceId, collectionId }: CollectionVariablesProps): ReactNode {
  const { t } = useI18n();
  const onPinChanged = useContext(PinChanged);
  const [environments, setEnvironments] = useState<readonly EnvironmentView[]>([]);
  const where = { scope: 'collection', workspaceId, elementId: collectionId } as const;
  const [variables, setVariables] = useState<readonly VariableRow[] | undefined>(undefined);
  const [pin, setPin] = useState<Pin | undefined>(undefined);
  useEffect(() => {
    let current = true;
    void api.table(where, 'get').then((outcome) => {
      if (current && outcome.ok) setVariables(outcome.variables);
    });
    void api.list(workspaceId).then((list) => {
      if (current) setEnvironments(list);
    });
    void api.pinOf(collectionId).then((found) => {
      if (current) setPin(found);
    });
    return () => {
      current = false;
    };
    // The table is read again when another collection is shown.
  }, [api, workspaceId, collectionId]);
  const change = async (environmentId: string | undefined, isDefault: boolean): Promise<void> => {
    const outcome = await api.pin(collectionId, environmentId, isDefault);
    if (outcome.ok) {
      setPin(outcome.pin);
      onPinChanged();
    }
  };
  const run = async (action: 'persistAll' | 'resetAll'): Promise<void> => {
    const outcome = await api.table(where, action);
    if (outcome.ok) setVariables(outcome.variables);
  };
  if (variables === undefined) return <p>{t('env.loadingVariables')}</p>;
  return (
    <div>
      <label>
        {t('env.pinnedEnvironment')}
        <select
          value={pin?.environmentId ?? ''}
          onChange={(event) => {
            void change(event.target.value === '' ? undefined : event.target.value, pin?.isDefault ?? false);
          }}
        >
          <option value="">{t('common.none')}</option>
          {environments.map((environment) => (
            <option key={environment.id} value={environment.id}>
              {environment.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          disabled={pin === undefined}
          checked={pin?.isDefault ?? false}
          onChange={(event) => {
            void change(pin?.environmentId, event.target.checked);
          }}
        />
        {t('env.pinDefault')}
      </label>
      <VariablesTable
        key={JSON.stringify(variables)}
        label={t('env.collectionLabel')}
        variables={variables}
        onSave={async (next) => {
          const outcome = await api.saveTable(where, next);
          if (outcome.ok) setVariables(outcome.variables);
          return outcome.ok ? undefined : outcome.problem;
        }}
        onPersistAll={() => run('persistAll')}
        onResetAll={() => run('resetAll')}
      />
    </div>
  );
}
