import type { Router } from '@api-client/ipc';
import type { CollectionService } from '@api-client/workspaces';
import type { z } from 'zod';
import {
  collectionsChangeChannel,
  collectionsCreateChannel,
  collectionsOverviewChannel,
  collectionsTreeChannel,
} from '../shared/collection-channels.js';
import { guard } from './workspaces-ipc.js';

type Change = z.infer<typeof collectionsChangeChannel.request>;

function apply(service: CollectionService, change: Change): { id: string } {
  switch (change.action) {
    case 'addFolder':
      return { id: service.addFolder(change.parentId, change.name).id };
    case 'addRequest':
      return { id: service.addRequest(change.parentId, change.name, change.method).id };
    case 'rename':
      return { id: service.rename(change.id, change.name).id };
    case 'description':
      return { id: service.setDescription(change.id, change.description).id };
    case 'delete':
      service.remove(change.id);
      return { id: change.id };
    case 'duplicate':
      return { id: service.duplicate(change.id).id };
    case 'move':
      service.move(change.id, change.parentId, change.index);
      return { id: change.id };
    case 'sort':
      service.sortChildren(change.workspaceId, change.parentId, change.by);
      return { id: change.parentId ?? change.workspaceId };
  }
}

/** Registers the collection channels; a refused operation becomes an answer the user interface can show. */
export function registerCollectionChannels(router: Router, service: CollectionService): void {
  router.register(collectionsTreeChannel, ({ workspaceId }) => Promise.resolve({ nodes: service.tree(workspaceId) }));
  router.register(collectionsCreateChannel, ({ workspaceId, name }) =>
    Promise.resolve(guard(() => service.createCollection(workspaceId, name))),
  );
  router.register(collectionsChangeChannel, (change) => Promise.resolve(guard(() => apply(service, change))));
  router.register(collectionsOverviewChannel, ({ id }) => Promise.resolve(guard(() => service.overview(id))));
}
