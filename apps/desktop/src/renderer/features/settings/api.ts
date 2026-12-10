import { createClient, type Invoke } from '@api-client/ipc';
import { versionsChannel } from '../../../shared/channels.js';
import {
  settingsAboutChannel,
  settingsGetChannel,
  settingsOpenLogsChannel,
  settingsResetChannel,
  settingsUpdateChannel,
} from '../../../shared/settings-channels.js';
import {
  filesChooseDirectoryChannel,
  filesDefaultsChannel,
  filesListEmbeddedChannel,
  filesRemoveEmbeddedChannel,
  filesRenameEmbeddedChannel,
  type EmbeddedFileMessage,
} from '../../../shared/file-channels.js';

export type SettingValue = boolean | number | string;
export type SettingValues = Readonly<Record<string, SettingValue>>;
export type SettingsTab = 'general' | 'themes' | 'certificates' | 'proxy' | 'update' | 'shortcuts' | 'state';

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

/** A file kept in the database as a test data file. */
export type EmbeddedFileInfo = EmbeddedFileMessage;

type RenameOutcome =
  { readonly ok: true; readonly files: readonly EmbeddedFileInfo[] } | { readonly ok: false; readonly problem: string };

/** The application settings of the open session and the About data, as plain functions. */
export interface AppSettingsApi {
  load(): Promise<AppSettings>;
  update(key: string, value: SettingValue): Promise<UpdateOutcome>;
  reset(tab: SettingsTab): Promise<SettingValues>;
  about(): Promise<About>;
  openLogs(): Promise<boolean>;
  /** The folder the working directory is while the option is empty: the default of the operating system. */
  defaultWorkingDirectory(): Promise<string>;
  /** Asks for a folder; undefined when the user cancels. */
  chooseWorkingDirectory(): Promise<string | undefined>;
  embeddedFiles(): Promise<readonly EmbeddedFileInfo[]>;
  renameEmbedded(id: string, name: string): Promise<RenameOutcome>;
  removeEmbedded(id: string): Promise<readonly EmbeddedFileInfo[]>;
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
    defaultWorkingDirectory: async () => (await call(filesDefaultsChannel, {})).workingDirectory,
    chooseWorkingDirectory: async () => (await call(filesChooseDirectoryChannel, {})).path,
    embeddedFiles: async () => (await call(filesListEmbeddedChannel, {})).files,
    renameEmbedded: (id, name) => call(filesRenameEmbeddedChannel, { id, name }),
    removeEmbedded: async (id) => (await call(filesRemoveEmbeddedChannel, { id })).files,
  };
}
