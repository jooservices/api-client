import type { Router } from '@api-client/ipc';
import { WorkspaceError, type Workspace, type WorkspaceService } from '@api-client/workspaces';
import {
  workspacesChangeChannel,
  workspacesCreateChannel,
  workspacesDeleteChannel,
  workspacesDocumentChannel,
  workspacesDuplicateChannel,
  workspacesElementsChannel,
  workspacesListChannel,
  workspacesOverviewChannel,
} from '../shared/workspace-channels.js';

type Outcome<T> = { ok: true; value: T } | { ok: false; code: string; message: string };

/** A refused workspace operation becomes an answer the user interface can show; other errors are real failures. */
export function guard<T>(action: () => T): Outcome<T> {
  try {
    return { ok: true, value: action() };
  } catch (error) {
    if (error instanceof WorkspaceError) return { ok: false, code: error.code, message: error.message };
    throw error;
  }
}

/** Registers the workspace channels; every call works on the workspaces of the profile of the running session. */
export function registerWorkspaceChannels(router: Router, service: WorkspaceService, profileId: () => string): void {
  router.register(workspacesListChannel, ({ filter }) => Promise.resolve(service.list(profileId(), filter)));
  router.register(workspacesCreateChannel, (input) => Promise.resolve(guard(() => service.create(profileId(), input))));
  router.register(workspacesChangeChannel, ({ id, change }) =>
    Promise.resolve(guard(() => applyChange(service, id, change))),
  );
  router.register(workspacesDuplicateChannel, ({ id }) => Promise.resolve(guard(() => service.duplicate(id))));
  router.register(workspacesDeleteChannel, ({ id, confirmation }) =>
    Promise.resolve(
      guard(() => {
        service.remove(id, confirmation);
        return {};
      }),
    ),
  );
  router.register(workspacesOverviewChannel, ({ id }) => Promise.resolve(guard(() => service.overview(id))));
  router.register(workspacesDocumentChannel, (request) =>
    Promise.resolve(
      guard(() => {
        if (request.action === 'create')
          return service.createDocument(request.workspaceId, request.title, request.body);
        if (request.action === 'update') return service.updateDocument(request.id, request.title, request.body);
        return service.pinDocument(request.id);
      }),
    ),
  );
  router.register(workspacesElementsChannel, ({ action, ids, toWorkspaceId }) =>
    Promise.resolve(
      guard(() => ({
        count: action === 'move' ? service.moveElements(ids, toWorkspaceId) : service.copyElements(ids, toWorkspaceId),
      })),
    ),
  );
}

type ChangeRequest =
  | { kind: 'rename'; name: string }
  | { kind: 'description'; description: string }
  | { kind: 'favourite'; favourite: boolean }
  | { kind: 'tags'; tags: string[] }
  | { kind: 'settings'; defaultEnvironment?: string | undefined; themeColor?: string | undefined }
  | { kind: 'open' };

function applyChange(service: WorkspaceService, id: string, change: ChangeRequest): Workspace {
  switch (change.kind) {
    case 'rename':
      return service.rename(id, change.name);
    case 'description':
      return service.setDescription(id, change.description);
    case 'favourite':
      return service.setFavourite(id, change.favourite);
    case 'tags':
      return service.setTags(id, change.tags);
    case 'settings':
      return service.setSettings(id, { defaultEnvironment: change.defaultEnvironment, themeColor: change.themeColor });
    case 'open':
      return service.open(id);
  }
}
