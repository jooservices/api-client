import type { Router } from '@api-client/ipc';
import type { ChangelogService, SavedRequestService, TrashService } from '@api-client/workspaces';
import {
  savedRequestCopyChannel,
  savedRequestReadChannel,
  savedRequestRemoveChannel,
  savedRequestSaveChannel,
  savedRequestUndoChannel,
  savedRequestUpdateChannel,
} from '../shared/saved-request-channels.js';
import { guard } from './workspaces-ipc.js';

export interface SavedRequestDeps {
  readonly saved: SavedRequestService;
  readonly changelog: ChangelogService;
  readonly trash: TrashService;
}

/** A token that undoes the delete of a collection by recovering it from the trash. */
const TRASH_TOKEN = 'trash:';

/**
 * Registers the channels that save, read, copy, delete and restore requests; `author` names the signed-in profile. A
 * delete of a collection goes to the trash; everything else is tracked in the changelog of its collection.
 */
export function registerSavedRequestChannels(router: Router, services: SavedRequestDeps, author: () => string): void {
  const { saved, changelog, trash } = services;
  router.register(savedRequestSaveChannel, (input) =>
    Promise.resolve(
      guard(() =>
        changelog.track({ nodeIds: [input.parentId] }, author(), () => saved.save({ ...input, createdBy: author() })),
      ),
    ),
  );
  router.register(savedRequestUpdateChannel, ({ id, ...input }) =>
    Promise.resolve(guard(() => changelog.track({ nodeIds: [id] }, author(), () => saved.update(id, input)))),
  );
  router.register(savedRequestReadChannel, ({ id }) => Promise.resolve(guard(() => saved.read(id))));
  router.register(savedRequestCopyChannel, ({ ids, targetParentId, asCopy }) =>
    Promise.resolve(
      guard(() =>
        changelog.track({ nodeIds: [targetParentId] }, author(), () => ({
          ids: saved.copy(ids, targetParentId, asCopy).map((node) => node.id),
        })),
      ),
    ),
  );
  router.register(savedRequestRemoveChannel, ({ id }) =>
    Promise.resolve(
      guard(() => {
        if (!trash.isCollection(id)) return changelog.track({ nodeIds: [id] }, author(), () => saved.remove(id));
        const entry = trash.trash(id, author());
        return { token: `${TRASH_TOKEN}${entry.id}`, id, name: entry.name };
      }),
    ),
  );
  router.register(savedRequestUndoChannel, ({ token }) =>
    Promise.resolve(
      guard(() => {
        if (token.startsWith(TRASH_TOKEN)) return { id: trash.recover(token.slice(TRASH_TOKEN.length), author()).id };
        return { id: saved.undo(token).id };
      }),
    ),
  );
}
