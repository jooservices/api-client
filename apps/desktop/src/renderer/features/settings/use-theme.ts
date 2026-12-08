import { createClient, type Invoke } from '@api-client/ipc';
import { resolveTheme, type Appearance, type ThemeChoice, type ThemeId } from '@api-client/ui';
import { useCallback, useEffect, useState } from 'react';
import { appearanceChannel } from '../../../shared/channels.js';
import type { AppSettingsApi, SettingDefinition, SettingValues } from './api.js';

const DEFAULT_CHOICE: ThemeChoice = { sync: true, light: 'light', dark: 'dark', fixed: 'light' };

const text = (values: SettingValues, key: string, fallback: string): string => {
  const value = values[key];
  return typeof value === 'string' ? value : fallback;
};

/** The theme options of the settings, with the defaults for what is missing. */
export function themeChoiceOf(values: SettingValues): ThemeChoice {
  return {
    sync: values['theme.sync'] !== false,
    light: text(values, 'theme.light', DEFAULT_CHOICE.light),
    dark: text(values, 'theme.dark', DEFAULT_CHOICE.dark),
    fixed: text(values, 'theme.fixed', DEFAULT_CHOICE.fixed),
  };
}

/** With the sync on the light and the dark choice are shown; with it off the one fixed theme. */
export function themeVisible(definition: SettingDefinition, values: SettingValues): boolean {
  if (definition.key === 'theme.sync') return true;
  const sync = values['theme.sync'] !== false;
  return definition.key === 'theme.fixed' ? !sync : sync;
}

export type AppearanceListener = (listener: (appearance: unknown) => void) => () => void;

/** How the operating system looks: asked once through IPC, then told whenever it changes. */
export function useAppearance(invoke: Invoke, onChanged: AppearanceListener | undefined): Appearance {
  const [appearance, setAppearance] = useState<Appearance>('light');
  useEffect(() => {
    let current = true;
    createClient(invoke)(appearanceChannel, {}).then(
      (reply) => {
        if (current) setAppearance(reply.appearance);
      },
      () => undefined,
    );
    const stop = onChanged?.((next) => {
      if (next === 'light' || next === 'dark') setAppearance(next);
    });
    return () => {
      current = false;
      stop?.();
    };
  }, [invoke, onChanged]);
  return appearance;
}

export interface ThemeControl {
  readonly theme: ThemeId;
  /** Reads the settings again; called after the settings window changed an option, so a change applies at once. */
  readonly refresh: () => void;
}

/** The theme to show: the user's choice from the settings (the defaults until they load) and the system appearance. */
export function useTheme(api: AppSettingsApi | undefined, appearance: Appearance): ThemeControl {
  const [choice, setChoice] = useState<ThemeChoice>(DEFAULT_CHOICE);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (api === undefined) return undefined;
    let current = true;
    api.load().then(
      (settings) => {
        if (current) setChoice(themeChoiceOf(settings.values));
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [api, version]);
  const refresh = useCallback((): void => {
    setVersion((count) => count + 1);
  }, []);
  return { theme: resolveTheme(choice, appearance), refresh };
}
