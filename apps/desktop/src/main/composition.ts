import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import {
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  MemoryKeyStore,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileRepository,
  profileMigrations,
  type KeychainStore,
} from '@api-client/profiles';
import { HeaderPresets } from '@api-client/network';
import { SqliteHeaderPresetRepository, networkMigrations } from '@api-client/network/adapters';
import { CustomMethods, History } from '@api-client/requests';
import {
  SqliteCustomMethodRepository,
  SqliteHistoryRepository,
  requestMigrations,
} from '@api-client/requests/adapters';
import {
  defaultDatabasePath,
  migrate,
  normalizePlatform,
  openConnection,
  platformMigrations,
} from '@api-client/storage';
import {
  CollectionService,
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteNodeRepository,
  SqliteWorkspaceRepository,
  WorkspaceService,
  workspaceMigrations,
} from '@api-client/workspaces';
import { randomUUID } from 'node:crypto';

type Env = Readonly<Record<string, string | undefined>>;

const databasePath = (env: Env): string =>
  defaultDatabasePath({ platform: normalizePlatform(process.platform), home: homedir(), env });

/** The custom methods of the request builder, kept in the same database as the sessions. */
export function createCustomMethods(env: Env): CustomMethods {
  return new CustomMethods(new SqliteCustomMethodRepository(openConnection(databasePath(env))));
}

/** The request history of the profiles, kept in the same database as the sessions. */
export function createHistory(env: Env): History {
  return new History({
    repository: new SqliteHistoryRepository(openConnection(databasePath(env))),
    clock: { now: () => new Date() },
    ids: { next: () => randomUUID() },
  });
}

/** The header presets of the profiles, kept in the same database as the sessions. */
export function createHeaderPresets(env: Env): HeaderPresets {
  return new HeaderPresets(new SqliteHeaderPresetRepository(openConnection(databasePath(env))), {
    next: () => randomUUID(),
  });
}

/** The workspaces of the profiles, kept in the same database as the sessions. */
export function createWorkspaces(env: Env): WorkspaceService {
  const connection = openConnection(databasePath(env));
  return new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(connection),
    documents: new SqliteDocumentRepository(connection),
    elements: new SqliteElementRepository(connection),
    activity: new SqliteActivityLog(connection),
    clock: { now: () => new Date() },
    ids: { next: () => randomUUID() },
  });
}

/** The collections, folders and requests of the workspaces, kept in the same database as the sessions. */
export function createCollections(env: Env): CollectionService {
  const connection = openConnection(databasePath(env));
  return new CollectionService({
    nodes: new SqliteNodeRepository(connection),
    activity: new SqliteActivityLog(connection),
    clock: { now: () => new Date() },
    ids: { next: () => randomUUID() },
  });
}

/** Opens the application database, applies the migrations and builds the session service. */
export async function createSession(env: Env, keychain: KeychainStore): Promise<SessionService> {
  const path = databasePath(env);
  mkdirSync(dirname(path), { recursive: true });
  const processStartedAt = new Date();
  await migrate(path, [
    ...platformMigrations,
    ...profileMigrations,
    ...requestMigrations,
    ...workspaceMigrations,
    ...networkMigrations,
  ]);
  const connection = openConnection(path);
  const ids = { next: () => randomUUID() };
  return new SessionService(
    {
      profiles: new SqliteProfileRepository(connection),
      mover: new SqliteGuestDataMover(connection, { ids }),
      keys: new MemoryKeyStore(),
      hasher: new CryptoPasswordHasher(),
      wrapper: new CryptoKeyWrapper(),
      keychain,
      clock: { now: () => new Date() },
      ids,
    },
    processStartedAt,
  );
}
