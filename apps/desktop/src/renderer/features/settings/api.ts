import { createClient, type Invoke } from '@api-client/ipc';
import { versionsChannel } from '../../../shared/channels.js';
import {
  settingsAboutChannel,
  settingsGetChannel,
  settingsOpenLogsChannel,
  settingsResetChannel,
  settingsUpdateChannel,
} from '../../../shared/settings-channels.js';

export type SettingValue = boolean | number | string;
export type SettingValues = Readonly<Record<string, SettingValue>>;
export type SettingsTab = 'general' | 'themes' | 'update' | 'shortcuts' | 'state';

type SettingKind =
  | { readonly kind: 'boolean' }
  | { readonly kind: 'choice'; readonly options: readonly string[] }
  | { readonly kind: 'integer'; readonly min: number; readonly max: number }
  | { readonly kind: 'text'; readonly maxLength: number };

export interface SettingDefinition {
  readonly key: string;
  readonly tab: SettingsTab;
  readonly section: string;
  readonly kind: SettingKind;
  readonly default: SettingValue;
}

export interface AppSettings {
  readonly definitions: readonly SettingDefinition[];
  readonly values: SettingValues;
}

interface Notice {
  readonly name: string;
  readonly version: string;
  readonly licence: string;
}

export interface About {
  readonly version: string;
  readonly build: string;
  readonly databasePath: string;
  readonly logsFolder: string;
  readonly notices: readonly Notice[];
}

type UpdateOutcome =
  { readonly ok: true; readonly values: SettingValues } | { readonly ok: false; readonly problem: string };

/** The application settings of the open session and the About data, as plain functions. */
export interface AppSettingsApi {
  load(): Promise<AppSettings>;
  update(key: string, value: SettingValue): Promise<UpdateOutcome>;
  reset(tab: SettingsTab): Promise<SettingValues>;
  about(): Promise<About>;
  openLogs(): Promise<boolean>;
}

export function createAppSettingsApi(invoke: Invoke): AppSettingsApi {
  const call = createClient(invoke);
  return {
    load: () => call(settingsGetChannel, {}),
    update: (key, value) => call(settingsUpdateChannel, { key, value }),
    reset: async (tab) => (await call(settingsResetChannel, { tab })).values,
    about: async () => {
      const [versions, about] = await Promise.all([call(versionsChannel, {}), call(settingsAboutChannel, {})]);
      return { version: versions.app, ...about };
    },
    openLogs: async () => (await call(settingsOpenLogsChannel, {})).opened,
  };
}
