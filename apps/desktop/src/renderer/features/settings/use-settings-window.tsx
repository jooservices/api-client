import { useCallback, useState, type ReactNode } from 'react';
import type { FooterHandler } from '../../shell/footer-commands.js';
import type { AppSettingsApi } from './api.js';
import { SettingsWindow } from './settings-window.js';
import { useSettingsShortcut } from './use-settings-shortcut.js';

export interface SettingsWindowControl {
  /** The Settings item of the Tools menu and the palette; empty when there are no settings to show. */
  readonly footer: Readonly<Record<string, FooterHandler>>;
  /** The settings window while it is open. */
  readonly window: ReactNode;
}

/** The application settings of a window: the Ctrl or Cmd and comma shortcut, the Tools item and the window itself. */
export function useSettingsWindow(api: AppSettingsApi | undefined, locked: boolean): SettingsWindowControl {
  const [isOpen, setOpen] = useState(false);
  const available = api !== undefined && !locked;
  const open = useCallback((): void => {
    setOpen(true);
  }, []);
  useSettingsShortcut(available, open);
  return {
    footer: available ? { settings: { pressed: false, run: open } } : {},
    window:
      isOpen && available ? (
        <SettingsWindow
          api={api}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null,
  };
}
