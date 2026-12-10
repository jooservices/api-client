import { defineChannel } from '@api-client/ipc';
import { z } from 'zod';
import { authChannels } from './auth-channels.js';
import { changelogChannels } from './changelog-channels.js';
import { consoleChannels } from './console-channels.js';
import { certificateChannels } from './certificate-channels.js';
import { proxyChannels } from './proxy-channels.js';
import { cookieChannels } from './cookie-channels.js';
import { snippetChannels } from './snippet-channels.js';
import { exampleChannels } from './example-channels.js';
import { executionChannels } from './execution-channels.js';
import { fileChannels } from './file-channels.js';
import { historyChannels } from './history-channels.js';
import { homeChannels } from './home-channels.js';
import { searchChannels } from './search-channels.js';
import { manageProfileChannels } from './manage-profile-channels.js';
import { networkChannels } from './network-channels.js';
import { environmentChannels } from './environment-channels.js';
import { variableChannels } from './variable-channels.js';
import { settingsChannels } from './settings-channels.js';
import { profileChannels, sessionSchema as session } from './profile-channels.js';
import { collectionChannels } from './collection-channels.js';
import { requestChannels } from './request-channels.js';
import { savedRequestChannels } from './saved-request-channels.js';
import { workspaceChannels } from './workspace-channels.js';

const versions = z.object({
  app: z.string(),
  electron: z.string(),
  node: z.string(),
  chromium: z.string(),
  sqlite: z.string(),
});

const nothing = z.object({});

export const versionsChannel = defineChannel('app.versions', nothing, versions);
/** How the operating system looks now: the theme follows it while "Sync with system" is on. */
export const appearanceChannel = defineChannel(
  'app.appearance',
  nothing,
  z.object({ appearance: z.enum(['light', 'dark']) }),
);
export const sessionChannel = defineChannel('session.get', nothing, session);
export const startGuestChannel = defineChannel('session.startGuest', nothing, session);
export const recoverChannel = defineChannel('session.recover', nothing, session);
export const declineRecoveryChannel = defineChannel('session.declineRecovery', nothing, session);
export const discardAndQuitChannel = defineChannel('session.discardAndQuit', nothing, session);

export const channels = [
  versionsChannel,
  appearanceChannel,
  sessionChannel,
  startGuestChannel,
  recoverChannel,
  declineRecoveryChannel,
  discardAndQuitChannel,
  ...profileChannels,
  ...manageProfileChannels,
  ...requestChannels,
  ...workspaceChannels,
  ...executionChannels,
  ...fileChannels,
  ...networkChannels,
  ...cookieChannels,
  ...certificateChannels,
  ...proxyChannels,
  ...snippetChannels,
  ...collectionChannels,
  ...historyChannels,
  ...savedRequestChannels,
  ...consoleChannels,
  ...exampleChannels,
  ...changelogChannels,
  ...homeChannels,
  ...searchChannels,
  ...variableChannels,
  ...settingsChannels,
  ...environmentChannels,
  ...authChannels,
] as const;

/** Sent by the main process when the user tries to close a window that has a guest session. */
export const CLOSE_REQUESTED_EVENT = 'app.closeRequested';

/** Sent by the main process with the new appearance when the operating system changes between light and dark. */
export const APPEARANCE_CHANGED_EVENT = 'app.appearanceChanged';
