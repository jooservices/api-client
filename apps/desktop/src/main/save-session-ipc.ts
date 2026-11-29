import type { Router } from '@api-client/ipc';
import type { SessionService } from '@api-client/profiles';
import {
  sessionCancelSaveChannel,
  sessionPrepareSaveChannel,
  sessionSaveConflictsChannel,
  sessionSaveIntoNewChannel,
  sessionSaveIntoProfileChannel,
  sessionUnsavedItemsChannel,
} from '../shared/profile-channels.js';

/** The channels with which a guest saves the session into a new or an existing profile. */
export function registerSaveSessionChannels(router: Router, session: SessionService): void {
  router.register(sessionSaveIntoNewChannel, (input) => session.saveIntoNewProfile(input));
  router.register(sessionPrepareSaveChannel, ({ profileId, password }) =>
    Promise.resolve(session.prepareSave(profileId, password)),
  );
  router.register(sessionSaveConflictsChannel, ({ target }) =>
    Promise.resolve({ conflicts: session.saveConflicts(target) }),
  );
  router.register(sessionSaveIntoProfileChannel, (choices) => session.saveIntoProfile(choices));
  router.register(sessionUnsavedItemsChannel, () => Promise.resolve({ count: session.unsavedItems() }));
  router.register(sessionCancelSaveChannel, () => {
    session.cancelSave();
    return Promise.resolve({});
  });
}
