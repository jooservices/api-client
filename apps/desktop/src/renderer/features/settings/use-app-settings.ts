import { useCallback, useEffect, useState } from 'react';
import type { AppSettings, AppSettingsApi, SettingValue, SettingValues, SettingsTab } from './api.js';

type SettingsState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly settings: AppSettings; readonly problem: string | undefined };

export interface UseAppSettings {
  readonly state: SettingsState;
  /** Changes one option; it applies at once (there is no Save button). Resolves to whether the value was accepted. */
  readonly update: (key: string, value: SettingValue) => Promise<boolean>;
  readonly reset: (tab: SettingsTab) => Promise<void>;
}

/** The state with new values and problem, once the options are loaded. */
function ready(state: SettingsState, values: SettingValues, problem: string | undefined): SettingsState {
  return state.status === 'ready' ? { status: 'ready', settings: { ...state.settings, values }, problem } : state;
}

const valuesOf = (state: SettingsState): SettingValues => (state.status === 'ready' ? state.settings.values : {});

/** The options of the open session: loaded once, then kept in step with every change the window makes. */
export function useAppSettings(api: AppSettingsApi, onChanged?: () => void): UseAppSettings {
  const [state, setState] = useState<SettingsState>({ status: 'loading' });
  useEffect(() => {
    let current = true;
    api.load().then(
      (settings) => {
        if (current) setState({ status: 'ready', settings, problem: undefined });
      },
      () => {
        if (current) setState({ status: 'failed' });
      },
    );
    return () => {
      current = false;
    };
  }, [api]);
  const update = useCallback(
    async (key: string, value: SettingValue): Promise<boolean> => {
      // The option shows its new value at once; a refused value is taken back when the answer arrives.
      let before: SettingValue | undefined;
      setState((previous) => {
        before = valuesOf(previous)[key];
        return ready(previous, { ...valuesOf(previous), [key]: value }, undefined);
      });
      const outcome = await api.update(key, value);
      setState((previous) => {
        if (outcome.ok) return ready(previous, outcome.values, undefined);
        const current = valuesOf(previous);
        const values =
          before === undefined
            ? Object.fromEntries(Object.entries(current).filter(([name]) => name !== key))
            : { ...current, [key]: before };
        return ready(previous, values, outcome.problem);
      });
      if (outcome.ok) onChanged?.();
      return outcome.ok;
    },
    [api, onChanged],
  );
  const reset = useCallback(
    async (tab: SettingsTab): Promise<void> => {
      const values = await api.reset(tab);
      setState((previous) => ready(previous, values, undefined));
      onChanged?.();
    },
    [api, onChanged],
  );
  return { state, update, reset };
}
