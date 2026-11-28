import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import {
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  MemoryKeyStore,
  SessionService,
  SqliteProfileRepository,
  profileMigrations,
} from '@api-client/profiles';
import { CustomMethods } from '@api-client/requests';
import { SqliteCustomMethodRepository, requestMigrations } from '@api-client/requests/adapters';
import {
  defaultDatabasePath,
  migrate,
  normalizePlatform,
  openConnection,
  platformMigrations,
} from '@api-client/storage';
import {
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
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

/** Opens the application database, applies the migrations and builds the session service. */
export async function createSession(env: Env): Promise<SessionService> {
  const path = databasePath(env);
  mkdirSync(dirname(path), { recursive: true });
  const processStartedAt = new Date();
  await migrate(path, [...platformMigrations, ...profileMigrations, ...requestMigrations, ...workspaceMigrations]);
  const connection = openConnection(path);
  return new SessionService(
    {
      profiles: new SqliteProfileRepository(connection),
      keys: new MemoryKeyStore(),
      hasher: new CryptoPasswordHasher(),
      wrapper: new CryptoKeyWrapper(),
      clock: { now: () => new Date() },
      ids: { next: () => randomUUID() },
    },
    processStartedAt,
  );
}
