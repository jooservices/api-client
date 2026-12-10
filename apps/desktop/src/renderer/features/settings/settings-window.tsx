import { Dialog, useI18n } from '@api-client/ui';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CertificatesApi } from '../certificates/api.js';
import type { ProxyApi } from '../proxy/api.js';
import { CertificatesPanel } from './certificates-panel.js';
import type { AppSettingsApi } from './api.js';
import { settingsTabs, type TabId } from './copy.js';
import { InfoTab, type AboutState } from './info-tabs.js';
import { OptionsTab } from './options-tab.js';
import { ProxyPanel } from './proxy-panel.js';
import { settingsIndex } from './settings-search.js';
import { ShortcutsTab } from './shortcuts-tab.js';
import { useAppSettings } from './use-app-settings.js';
import { themeVisible } from './use-theme.js';

export interface SettingsWindowProps {
  readonly api: AppSettingsApi;
  readonly onClose: () => void;
  /** Called after an option changed, so that the features that follow it can read it again. */
  readonly onChanged?: (() => void) | undefined;
  /** The client certificates; without it the Certificates tab shows only the CA options. */
  readonly certificates?: CertificatesApi | undefined;
  /** The proxy password; without it the Proxy tab shows only the options. */
  readonly proxy?: ProxyApi | undefined;
}

/** The About data of the machine, loaded once when the window opens. */
function useAbout(api: AppSettingsApi): AboutState {
  const [about, setAbout] = useState<AboutState>('loading');
  useEffect(() => {
    let current = true;
    api.about().then(
      (loaded) => {
        if (current) setAbout(loaded);
      },
      () => {
        if (current) setAbout('failed');
      },
    );
    return () => {
      current = false;
    };
  }, [api]);
  return about;
}

/** The settings window (Ctrl or Cmd and comma): General, Themes, Shortcuts, Data, Add-ons, Certificates, Proxy, Update, About. */
export function SettingsWindow({ api, onClose, onChanged, certificates, proxy }: SettingsWindowProps): ReactNode {
  const { t } = useI18n();
  const [tab, setTab] = useState<TabId>('general');
  const settings = useAppSettings(api, onChanged);
  const about = useAbout(api);
  const index = useMemo(() => settingsIndex(t), [t]);
  const [query, setQuery] = useState('');
  const match = index.search(query);
  const search = (value: string): void => {
    setQuery(value);
    const next = index.search(value);
    const first = settingsTabs(t).find((entry) => next.tabs.includes(entry.id));
    if (first !== undefined && !next.tabs.includes(tab)) setTab(first.id);
  };
  const workingDirectory = useMemo(
    () => ({ defaultPath: () => api.defaultWorkingDirectory(), choose: () => api.chooseWorkingDirectory() }),
    [api],
  );
  return (
    <Dialog title={t('header.settings')} onEscape={onClose}>
      <input
        type="search"
        aria-label={t('appSettings.search')}
        placeholder={t('appSettings.search')}
        value={query}
        onChange={(event) => {
          search(event.target.value);
        }}
      />
      <div
        role="tablist"
        aria-label={t('appSettings.sectionsLabel')}
        style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}
      >
        {settingsTabs(t)
          .filter((entry) => match.tabs.includes(entry.id))
          .map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`settings-tab-${entry.id}`}
              aria-selected={entry.id === tab}
              aria-controls="settings-panel"
              onClick={() => {
                setTab(entry.id);
              }}
            >
              {entry.title}
            </button>
          ))}
      </div>
      {match.tabs.length === 0 ? <p role="status">{t('appSettings.searchNone')}</p> : null}
      <div
        role="tabpanel"
        id="settings-panel"
        aria-labelledby={`settings-tab-${tab}`}
        hidden={!match.tabs.includes(tab)}
      >
        {tab === 'general' ? (
          <OptionsTab
            tab="general"
            settings={settings}
            title={t('appSettings.generalOptions')}
            only={match.keys}
            workingDirectory={workingDirectory}
          />
        ) : null}
        {tab === 'themes' ? (
          <OptionsTab
            tab="themes"
            settings={settings}
            title={t('appSettings.tab.themes')}
            visible={themeVisible}
            only={match.keys}
          />
        ) : null}
        {tab === 'certificates' ? (
          <CertificatesPanel settings={settings} only={match.keys} certificates={certificates} />
        ) : null}
        {tab === 'proxy' ? <ProxyPanel settings={settings} only={match.keys} proxy={proxy} /> : null}
        {tab === 'shortcuts' ? <ShortcutsTab settings={settings} only={match.keys} /> : null}
        <InfoTab tab={tab} about={about} api={api} settings={settings} />
      </div>
      <button type="button" data-autofocus onClick={onClose}>
        {t('action.close')}
      </button>
    </Dialog>
  );
}
