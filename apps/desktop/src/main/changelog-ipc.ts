import type { Router } from '@api-client/ipc';
import { DEFAULT_RETENTION_DAYS, type ChangelogService, type TrashService } from '@api-client/workspaces';
import {
  changelogListChannel,
  changelogRevertChannel,
  trashDeleteChannel,
  trashListChannel,
  trashRecoverChannel,
} from '../shared/changelog-channels.js';
import { guard } from './workspaces-ipc.js';

/** Registers the changelog and trash channels; listing the trash first purges what is older than the retention. */
export function registerChangelogChannels(
  router: Router,
  services: { readonly changelog: ChangelogService; readonly trash: TrashService },
  author: () => string,
): void {
  const { changelog, trash } = services;
  router.register(changelogListChannel, ({ collectionId }) =>
    Promise.resolve(guard(() => ({ entries: changelog.history(collectionId) }))),
  );
  router.register(changelogRevertChannel, ({ entryId }) =>
    Promise.resolve(
      guard(() => {
        changelog.revert(entryId, author());
        return {};
      }),
    ),
  );
  router.register(trashListChannel, ({ workspaceId }) =>
    Promise.resolve(
      guard(() => {
        trash.purge(DEFAULT_RETENTION_DAYS);
        return { items: trash.list(workspaceId), retentionDays: DEFAULT_RETENTION_DAYS };
      }),
    ),
  );
  router.register(trashRecoverChannel, ({ id }) =>
    Promise.resolve(guard(() => ({ id: trash.recover(id, author()).id }))),
  );
  router.register(trashDeleteChannel, ({ id }) =>
    Promise.resolve(
      guard(() => {
        trash.deleteForever(id);
        return {};
      }),
    ),
  );
}
