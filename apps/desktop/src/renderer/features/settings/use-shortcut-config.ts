import { resolveBindings } from '@api-client/settings';
import { useCallback, useEffect, useState } from 'react';
import { isMac } from '../../shell/platform.js';
import { defaultShortcuts, type ShortcutConfig } from '../../shell/use-shortcuts.js';
import type { AppSettingsApi } from './api.js';

export interface ShortcutConfigControl {
  readonly config: ShortcutConfig;
  /** Reads the settings again; called after the settings window changed an option. */
  readonly refresh: () => void;
}

/** The shortcuts of the open session: the defaults until the settings are loaded, then the user's own bindings. */
export function useShortcutConfig(api: AppSettingsApi | undefined, mac: boolean = isMac()): ShortcutConfigControl {
  const [config, setConfig] = useState<ShortcutConfig>(() => defaultShortcuts(mac));
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (api === undefined) return undefined;
    let current = true;
    api.load().then(
      (settings) => {
        if (current) {
          setConfig({
            enabled: settings.values['shortcuts.enabled'] !== false,
            bindings: resolveBindings(settings.values, mac),
          });
        }
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api, mac, version]);
  const refresh = useCallback((): void => {
    setVersion((count) => count + 1);
  }, []);
  return { config, refresh };
}
