import type { SessionService } from '@api-client/profiles';
import { Router } from '@api-client/ipc';
import { sqliteVersion } from '@api-client/storage';
import { app, ipcMain } from 'electron';
import {
  declineRecoveryChannel,
  discardAndQuitChannel,
  recoverChannel,
  sessionChannel,
  startGuestChannel,
  versionsChannel,
} from '../shared/channels.js';
import { profilesCheckChannel, profilesCreateChannel, profilesListChannel } from '../shared/profile-channels.js';
import type { Versions } from './about.js';
import { APP_ORIGIN } from './app-protocol.js';

export function versions(): Versions {
  return {
    app: app.getVersion(),
    electron: process.versions.electron,
    node: process.versions.node,
    chromium: process.versions.chrome,
    sqlite: sqliteVersion(),
  };
}

/** Registers every IPC channel behind one router that validates the sender and the request. */
export function registerIpc(devOrigin: string | undefined, session: SessionService): void {
  const router = new Router({
    isTrustedSender: (sender) =>
      typeof sender === 'string' && (sender.startsWith(APP_ORIGIN) || sender.startsWith(devOrigin ?? APP_ORIGIN)),
    onRejected: (channel, code) => {
      console.error(`ipc rejected ${channel}: ${code}`);
    },
  });
  router.register(versionsChannel, () => Promise.resolve(versions()));
  router.register(sessionChannel, () => Promise.resolve(session.snapshot()));
  router.register(startGuestChannel, () => Promise.resolve(session.startGuest()));
  router.register(recoverChannel, () => Promise.resolve(session.recover()));
  router.register(declineRecoveryChannel, () => Promise.resolve(session.declineRecovery()));
  router.register(profilesListChannel, () => Promise.resolve({ profiles: session.listProfiles() }));
  router.register(profilesCheckChannel, (form) => Promise.resolve(session.checkForm(form)));
  router.register(profilesCreateChannel, (input) => Promise.resolve(session.createProfile(input)));
  router.register(discardAndQuitChannel, () => {
    const snapshot = session.discard();
    setImmediate(() => {
      app.quit();
    });
    return Promise.resolve(snapshot);
  });
  ipcMain.handle('ipc', (event, channel: string, request: unknown) =>
    router.handle(channel, event.senderFrame?.url ?? '', request),
  );
}
