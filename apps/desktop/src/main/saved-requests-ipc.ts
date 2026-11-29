import type { Router } from '@api-client/ipc';
import type { SavedRequestService } from '@api-client/workspaces';
import {
  savedRequestCopyChannel,
  savedRequestReadChannel,
  savedRequestRemoveChannel,
  savedRequestSaveChannel,
  savedRequestUndoChannel,
  savedRequestUpdateChannel,
} from '../shared/saved-request-channels.js';
import { guard } from './workspaces-ipc.js';

/** Registers the channels that save, read, copy, delete and restore requests; `author` names the signed-in profile. */
export function registerSavedRequestChannels(router: Router, service: SavedRequestService, author: () => string): void {
  router.register(savedRequestSaveChannel, (input) =>
    Promise.resolve(guard(() => service.save({ ...input, createdBy: author() }))),
  );
  router.register(savedRequestUpdateChannel, ({ id, ...input }) =>
    Promise.resolve(guard(() => service.update(id, input))),
  );
  router.register(savedRequestReadChannel, ({ id }) => Promise.resolve(guard(() => service.read(id))));
  router.register(savedRequestCopyChannel, ({ ids, targetParentId, asCopy }) =>
    Promise.resolve(guard(() => ({ ids: service.copy(ids, targetParentId, asCopy).map((node) => node.id) }))),
  );
  router.register(savedRequestRemoveChannel, ({ id }) => Promise.resolve(guard(() => service.remove(id))));
  router.register(savedRequestUndoChannel, ({ token }) =>
    Promise.resolve(guard(() => ({ id: service.undo(token).id }))),
  );
}
