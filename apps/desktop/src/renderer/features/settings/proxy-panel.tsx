import { useI18n } from '@api-client/ui';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { ProxyApi } from '../proxy/api.js';
import type { SettingDefinition, SettingValues } from './api.js';
import { OptionsTab } from './options-tab.js';
import type { UseAppSettings } from './use-app-settings.js';

/** The options of the custom proxy are shown while it is on, and the user name while authentication is on. */
function proxyVisible(definition: SettingDefinition, values: SettingValues): boolean {
  if (definition.section === 'system' || definition.key === 'proxy.customEnabled') return true;
  if (values['proxy.customEnabled'] !== true) return false;
  return definition.key !== 'proxy.username' || values['proxy.authEnabled'] === true;
}

type PasswordState = 'loading' | 'set' | 'none';

/** The password of the proxy: it is a secret, so it is typed here, stored encrypted and never shown again. */
function ProxyPassword({ api }: { readonly api: ProxyApi }): ReactNode {
  const { t } = useI18n();
  const [state, setState] = useState<PasswordState>('loading');
  const [password, setPassword] = useState('');
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    let current = true;
    void api.hasPassword().then((has) => {
      if (current) setState(has ? 'set' : 'none');
    });
    return () => {
      current = false;
    };
  }, [api]);
  const save = useCallback(async (): Promise<void> => {
    const stored = await api.setPassword(password);
    setRefused(!stored);
    if (stored) {
      setPassword('');
      setState('set');
    }
  }, [api, password]);
  const remove = useCallback(async (): Promise<void> => {
    await api.clearPassword();
    setState('none');
  }, [api]);
  return (
    <fieldset>
      <legend>{t('proxy.passwordLabel')}</legend>
      <p role="status">
        {state === 'loading'
          ? t('proxy.passwordState')
          : state === 'set'
            ? t('proxy.passwordSet')
            : t('proxy.passwordNone')}
      </p>
      <label>
        {t('proxy.passwordLabel')}
        <input
          type="password"
          autoComplete="off"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
          }}
        />
      </label>
      <p>{t('proxy.passwordHint')}</p>
      {refused ? <p role="alert">{t('proxy.passwordInvalid')}</p> : null}
      <button
        type="button"
        disabled={password === ''}
        onClick={() => {
          void save();
        }}
      >
        {t('proxy.passwordSave')}
      </button>
      <button
        type="button"
        disabled={state !== 'set'}
        onClick={() => {
          void remove();
        }}
      >
        {t('proxy.passwordRemove')}
      </button>
    </fieldset>
  );
}

/** Settings > Proxy: the options, then the password of the proxy when the window can store it. */
export function ProxyPanel({
  settings,
  only,
  proxy,
}: {
  readonly settings: UseAppSettings;
  /** The options that match the search of the window; undefined shows every option. */
  readonly only: ReadonlySet<string> | undefined;
  readonly proxy: ProxyApi | undefined;
}): ReactNode {
  const { t } = useI18n();
  const values = settings.state.status === 'ready' ? settings.state.settings.values : undefined;
  const authenticated = values?.['proxy.customEnabled'] === true && values['proxy.authEnabled'] === true;
  return (
    <>
      <OptionsTab
        tab="proxy"
        settings={settings}
        title={t('appSettings.tab.proxy')}
        visible={proxyVisible}
        only={only}
      />
      {proxy === undefined || !authenticated ? null : <ProxyPassword api={proxy} />}
    </>
  );
}
