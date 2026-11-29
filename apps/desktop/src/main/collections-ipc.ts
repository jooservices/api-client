import type { Router } from '@api-client/ipc';
import type { ChangelogService, CollectionService, TrackScope, TrashService } from '@api-client/workspaces';
import type { z } from 'zod';
import {
  collectionsChangeChannel,
  collectionsCreateChannel,
  collectionsOverviewChannel,
  collectionsTreeChannel,
} from '../shared/collection-channels.js';
import { guard } from './workspaces-ipc.js';

type Change = z.infer<typeof collectionsChangeChannel.request>;

export interface CollectionDeps {
  readonly tree: CollectionService;
  readonly changelog: ChangelogService;
  readonly trash: TrashService;
}

/** The elements a change touches: the element and the parent it goes to; their collections record the change. */
function touched(change: Change): string[] {
  const element = 'id' in change ? [change.id] : [];
  return 'parentId' in change && change.parentId !== undefined ? [...element, change.parentId] : element;
}

function scopeOf(change: Change): TrackScope {
  return { nodeIds: touched(change), ...(change.action === 'sort' ? { workspaceId: change.workspaceId } : {}) };
}

function apply(services: CollectionDeps, change: Change): { id: string } {
  const { tree } = services;
  switch (change.action) {
    case 'addFolder':
      return { id: tree.addFolder(change.parentId, change.name).id };
    case 'addRequest':
      return { id: tree.addRequest(change.parentId, change.name, change.method).id };
    case 'rename':
      return { id: tree.rename(change.id, change.name).id };
    case 'description':
      return { id: tree.setDescription(change.id, change.description).id };
    case 'delete':
      tree.remove(change.id);
      return { id: change.id };
    case 'duplicate':
      return { id: tree.duplicate(change.id).id };
    case 'move':
      tree.move(change.id, change.parentId, change.index);
      return { id: change.id };
    case 'sort':
      tree.sortChildren(change.workspaceId, change.parentId, change.by);
      return { id: change.parentId ?? change.workspaceId };
  }
}

/**
 * Registers the collection channels. Every change runs tracked, so that its changelog entry, undo record and change
 * notice are written in the same transaction; a refused operation becomes an answer the user interface can show.
 */
export function registerCollectionChannels(router: Router, services: CollectionDeps, author: () => string): void {
  router.register(collectionsTreeChannel, ({ workspaceId }) =>
    Promise.resolve({ nodes: services.tree.tree(workspaceId) }),
  );
  router.register(collectionsCreateChannel, ({ workspaceId, name }) =>
    Promise.resolve(
      guard(() =>
        services.changelog.track({ workspaceId }, author(), () => services.tree.createCollection(workspaceId, name)),
      ),
    ),
  );
  router.register(collectionsChangeChannel, (change) =>
    Promise.resolve(
      guard(() => {
        if (change.action === 'delete' && services.trash.isCollection(change.id)) {
          services.trash.trash(change.id, author());
          return { id: change.id };
        }
        return services.changelog.track(scopeOf(change), author(), () => apply(services, change));
      }),
    ),
  );
  router.register(collectionsOverviewChannel, ({ id }) => Promise.resolve(guard(() => services.tree.overview(id))));
}
