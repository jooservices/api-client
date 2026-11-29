import type { Connection } from '@api-client/storage';
import {
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteWorkspaceRepository,
  WorkspaceService,
  type ActivityLog,
  type Clock,
  type IdGenerator,
} from './index.js';

/** A workspace service over the real SQLite repositories, for the tests of this module. */
export function workspaceService(
  connection: Connection,
  activity: ActivityLog,
  clock: Clock,
  ids: IdGenerator,
): WorkspaceService {
  return new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(connection),
    documents: new SqliteDocumentRepository(connection),
    elements: new SqliteElementRepository(connection),
    activity,
    clock,
    ids,
  });
}
