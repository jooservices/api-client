import { Dialog } from '@api-client/ui';
import { useEffect, useState, type ReactNode } from 'react';
import type { AppSettingsApi } from './api.js';
import { LATER, TABS, type TabId } from './copy.js';
import { AboutTab, AddonsTab, DataTab, UpdateTab, type AboutState } from './info-tabs.js';
import { OptionsTab } from './options-tab.js';
import { ShortcutsTab } from './shortcuts-tab.js';
import { useAppSettings } from './use-app-settings.js';

export interface SettingsWindowProps {
  readonly api: AppSettingsApi;
  readonly onClose: () => void;
  /** Called after an option changed, so that the features that follow it can read it again. */
  readonly onChanged?: (() => void) | undefined;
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
export function SettingsWindow({ api, onClose, onChanged }: SettingsWindowProps): ReactNode {
  const [tab, setTab] = useState<TabId>('general');
  const settings = useAppSettings(api, onChanged);
  const about = useAbout(api);
  const later = LATER[tab];
  return (
    <Dialog title="Settings" onEscape={onClose}>
      <div
        role="tablist"
        aria-label="Settings sections"
        style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap' }}
      >
        {TABS.map((entry) => (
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
      <div role="tabpanel" id="settings-panel" aria-labelledby={`settings-tab-${tab}`}>
        {tab === 'general' ? <OptionsTab tab="general" settings={settings} title="General options" /> : null}
        {tab === 'shortcuts' ? <ShortcutsTab settings={settings} /> : null}
        {tab === 'data' ? <DataTab about={about} /> : null}
        {tab === 'addons' ? <AddonsTab /> : null}
        {tab === 'update' ? <UpdateTab about={about} settings={settings} /> : null}
        {tab === 'about' ? (
          <AboutTab
            about={about}
            onOpenLogs={() => {
              void api.openLogs();
            }}
          />
        ) : null}
        {later === undefined ? null : <p>{later}</p>}
      </div>
      <button type="button" data-autofocus onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}
