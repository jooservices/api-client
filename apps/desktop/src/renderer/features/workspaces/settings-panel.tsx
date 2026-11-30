import { useI18n } from '@api-client/ui';
import { useState, type ReactNode } from 'react';
import type { Change, WorkspaceView } from './api.js';

/** Workspace settings: the default environment and the theme colour (folder sync is added with P07). */
export function SettingsPanel({
  workspace,
  onChange,
}: {
  readonly workspace: WorkspaceView;
  readonly onChange: (change: Change) => Promise<boolean>;
}): ReactNode {
  const { t } = useI18n();
  const [environment, setEnvironment] = useState(workspace.defaultEnvironment ?? '');
  const [color, setColor] = useState(workspace.themeColor ?? '#336699');
  return (
    <section aria-label={t('workspaces.settings')}>
      <h3>{t('header.settings')}</h3>
      <label>
        {t('workspaces.defaultEnv')}
        <input
          value={environment}
          onChange={(event) => {
            setEnvironment(event.target.value);
          }}
        />
      </label>
      <label>
        {t('workspaces.themeColor')}
        <input
          type="color"
          value={color}
          onChange={(event) => {
            setColor(event.target.value);
          }}
        />
      </label>
      <button
        type="button"
        onClick={() => {
          void onChange({
            kind: 'settings',
            ...(environment === '' ? {} : { defaultEnvironment: environment }),
            themeColor: color,
          });
        }}
      >
        {t('history.saveSettings')}
      </button>
    </section>
  );
}
