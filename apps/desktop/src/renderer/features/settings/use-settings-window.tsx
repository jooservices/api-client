import { useCallback, useState, type ReactNode } from 'react';
import type { FooterHandler } from '../../shell/footer-commands.js';
import type { CertificatesApi } from '../certificates/api.js';
import type { ProxyApi } from '../proxy/api.js';
import type { AppSettingsApi } from './api.js';
import { SettingsWindow } from './settings-window.js';

export interface SettingsWindowControl {
  /** The Settings item of the Tools menu and the palette; empty when there are no settings to show. */
  readonly footer: Readonly<Record<string, FooterHandler>>;
  /** The settings window while it is open. */
  readonly window: ReactNode;
  /** Opens the window (the Settings shortcut); undefined when there are no settings to show. */
  readonly open: (() => void) | undefined;
}

/** The application settings of a window: the Tools item, the window itself and the way to open it. */
export function useSettingsWindow(
  api: AppSettingsApi | undefined,
  locked: boolean,
  onChanged?: () => void,
  certificates?: CertificatesApi,
  proxy?: ProxyApi,
): SettingsWindowControl {
  const [isOpen, setOpen] = useState(false);
  const available = api !== undefined && !locked;
  const open = useCallback((): void => {
    setOpen(true);
  }, []);
  return {
    footer: available ? { settings: { pressed: false, run: open } } : {},
    open: available ? open : undefined,
    window:
      isOpen && available ? (
        <SettingsWindow
          api={api}
          onChanged={onChanged}
          certificates={certificates}
          proxy={proxy}
          onClose={() => {
            setOpen(false);
          }}
        />
      ) : null,
  };
}
