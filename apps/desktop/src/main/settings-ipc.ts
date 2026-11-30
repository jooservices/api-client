import type { Router } from '@api-client/ipc';
import { InvalidSettingError, SETTING_DEFINITIONS, type SettingsService } from '@api-client/settings';
import {
  settingsAboutChannel,
  settingsGetChannel,
  settingsOpenLogsChannel,
  settingsResetChannel,
  settingsUpdateChannel,
} from '../shared/settings-channels.js';
import { NOTICES } from './notices.js';

/** What the About, Data and Update tabs read from the machine. */
export interface AboutSource {
  readonly build: string;
  readonly databasePath: string;
  readonly logsFolder: string;
  /** Opens a folder in the file manager; resolves to an error text, or an empty text when it opened. */
  readonly openFolder: (path: string) => Promise<string>;
}

/** The settings channels: reading, changing and resetting the options of the open session, and the About data. */
export function registerSettingsChannels(
  router: Router,
  settings: SettingsService,
  profileId: () => string,
  about: AboutSource,
): void {
  router.register(settingsGetChannel, () =>
    Promise.resolve({ definitions: [...SETTING_DEFINITIONS], values: { ...settings.get(profileId()) } }),
  );
  router.register(settingsUpdateChannel, ({ key, value }) => {
    try {
      return Promise.resolve({ ok: true as const, values: { ...settings.update(profileId(), key, value) } });
    } catch (error) {
      if (error instanceof InvalidSettingError) return Promise.resolve({ ok: false as const, problem: error.problem });
      throw error;
    }
  });
  router.register(settingsResetChannel, ({ tab }) =>
    Promise.resolve({ values: { ...settings.resetTab(profileId(), tab) } }),
  );
  router.register(settingsAboutChannel, () =>
    Promise.resolve({
      build: about.build,
      databasePath: about.databasePath,
      logsFolder: about.logsFolder,
      notices: [...NOTICES],
    }),
  );
  router.register(settingsOpenLogsChannel, async () => ({ opened: (await about.openFolder(about.logsFolder)) === '' }));
}
