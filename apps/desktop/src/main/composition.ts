import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname } from 'node:path';
import { AuthService, defaultAuthRegistry, type AuthRegistry } from '@api-client/auth';
import { AUTH_ENCRYPTED_COLUMN, SqliteAuthStore, authMigrations, type WorkspaceKey } from '@api-client/auth/adapters';
import {
  CryptoArchiveSealer,
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  ManageProfile,
  MemoryKeyStore,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileData,
  SqliteProfileRepository,
  SqliteProfileSessions,
  profileMigrations,
  type KeychainStore,
} from '@api-client/profiles';
import { Certificates, CookieJarService, HeaderPresets, ProxyCredentials } from '@api-client/network';
import {
  CERTIFICATE_ENCRYPTED_COLUMN,
  PROXY_ENCRYPTED_COLUMN,
  SqliteCertificateRepository,
  SqliteCookieRepository,
  SqliteHeaderPresetRepository,
  SqliteProxyCredentialRepository,
  networkMigrations,
} from '@api-client/network/adapters';
import { SearchService } from '@api-client/search';
import { SqliteSearchIndex, searchMigrations } from '@api-client/search/adapters';
import { SettingsService } from '@api-client/settings';
import { SqliteSettingsRepository, settingsMigrations } from '@api-client/settings/adapters';
import { CustomMethods, EmbeddedFiles, History } from '@api-client/requests';
import {
  SqliteCustomMethodRepository,
  SqliteEmbeddedFileRepository,
  SqliteHistoryRepository,
  requestMigrations,
} from '@api-client/requests/adapters';
import {
  defaultDatabasePath,
  migrate,
  normalizePlatform,
  openConnection,
  platformMigrations,
  type Connection,
} from '@api-client/storage';
import {
  ChangelogService,
  CollectionService,
  ExampleService,
  FindReplaceService,
  SavedRequestService,
  SqliteActivityLog,
  SqliteChangelogRepository,
  SqliteChangeNotices,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteExampleRepository,
  SqliteNodeRepository,
  SqliteRecentElements,
  SqliteEnvironments,
  SqliteScopeVariables,
  SqliteRequestContentRepository,
  SqliteTransaction,
  SqliteTrashRepository,
  SqliteUndoRecords,
  SqliteWorkspaceRepository,
  TrashService,
  WorkspaceService,
  rootCollectionId,
  workspaceMigrations,
  type NodeRepository,
  type RecentElements,
} from '@api-client/workspaces';
import { Environments, Variables } from '@api-client/variables';
import { PostmanDynamicVariableProvider } from '@api-client/variables/adapters';
import { randomUUID } from 'node:crypto';

import type { VariableServices } from './variables-ipc.js';

type Env = Readonly<Record<string, string | undefined>>;

/** The data keys of the open sessions; they live only in memory and are shared by everything that encrypts values. */
const dataKeys = new MemoryKeyStore();

const clock = { now: () => new Date() };
const newIds = { next: () => randomUUID() };

export const databasePath = (env: Env): string =>
  defaultDatabasePath({ platform: normalizePlatform(process.platform), home: homedir(), env });

/** The application settings of the profiles, kept in the same database as the sessions. */
export function createSettings(env: Env): SettingsService {
  return new SettingsService(new SqliteSettingsRepository(openConnection(databasePath(env))));
}

/** The custom methods of the request builder, kept in the same database as the sessions. */
export function createCustomMethods(env: Env): CustomMethods {
  return new CustomMethods(new SqliteCustomMethodRepository(openConnection(databasePath(env))));
}

/** The embedded (test data) files of the profiles, kept in the same database as the sessions. */
export function createEmbeddedFiles(env: Env): EmbeddedFiles {
  return new EmbeddedFiles(new SqliteEmbeddedFileRepository(openConnection(databasePath(env))), () => randomUUID());
}

/** The request history of the profiles, kept in the same database as the sessions. */
export function createHistory(env: Env): History {
  return new History({
    repository: new SqliteHistoryRepository(openConnection(databasePath(env))),
    clock: { now: () => new Date() },
    ids: { next: () => randomUUID() },
  });
}

/** The cookie jars and the allowed domains of the profiles, kept in the same database as the sessions. */
export function createCookies(env: Env): CookieJarService {
  return new CookieJarService(new SqliteCookieRepository(openConnection(databasePath(env))), () => new Date());
}

/** The client certificates of the profiles; their passphrases are encrypted with the data key of the profile. */
export function createCertificates(env: Env): Certificates {
  const repository = new SqliteCertificateRepository(openConnection(databasePath(env)), (profileId) => {
    const key = dataKeys.get(profileId);
    if (key === undefined) throw new Error('There is no open session to decrypt the certificate passphrases.');
    return key;
  });
  return new Certificates(repository, newIds);
}

/** The proxy passwords of the profiles, encrypted with the data key of the profile. */
export function createProxyCredentials(env: Env): ProxyCredentials {
  const repository = new SqliteProxyCredentialRepository(
    openConnection(databasePath(env)),
    (profileId) => {
      const key = dataKeys.get(profileId);
      if (key === undefined) throw new Error('There is no open session to decrypt the proxy password.');
      return key;
    },
    newIds,
  );
  return new ProxyCredentials(repository);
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

export interface CollectionServices {
  readonly tree: CollectionService;
  readonly saved: SavedRequestService;
  readonly examples: ExampleService;
  readonly changelog: ChangelogService;
  readonly trash: TrashService;
  /** The search box over the elements of a workspace. */
  readonly search: SearchService;
  /** Find and replace over the elements of a workspace, with its undo. */
  readonly findReplace: FindReplaceService;
  /** The elements that changed last, for the Home page. */
  readonly recent: RecentElements;
  /** The variables of the global and the collection scopes, and how a saved request finds its collection. */
  readonly variableServices: VariableServices;
  /** The authorization of requests, folders and collections. */
  readonly auth: AuthServices;
}

/** The authorization service with what the tree adds to it: the chain of parents and the name of an element. */
export interface AuthServices {
  readonly service: AuthService;
  readonly registry: AuthRegistry;
  /** The ids of the parents of an element, from the nearest up to the collection. */
  readonly ancestorsOf: (elementId: string) => string[];
  /** What the window shows of an element that provides authorization. */
  readonly describe: (elementId: string) => { readonly name: string; readonly kind: string } | undefined;
}

/** The collections, folders and requests of the workspaces, kept in the same database as the sessions. */
export function createCollections(env: Env): CollectionServices {
  const connection = openConnection(databasePath(env));
  const nodes = new SqliteNodeRepository(connection);
  const activity = new SqliteActivityLog(connection);
  const clock = { now: () => new Date() };
  const ids = { next: () => randomUUID() };
  const contents = new SqliteRequestContentRepository(connection);
  const examples = new SqliteExampleRepository(connection);
  const dynamicVariables = new PostmanDynamicVariableProvider();
  const changelog = new ChangelogService({
    nodes,
    contents,
    entries: new SqliteChangelogRepository(connection),
    undo: new SqliteUndoRecords(connection),
    notices: new SqliteChangeNotices(connection),
    transaction: new SqliteTransaction(connection),
    clock,
    ids,
  });
  const trash = new TrashService({ nodes, trash: new SqliteTrashRepository(connection), changelog, clock, ids });
  const registry = defaultAuthRegistry();
  const auth: AuthServices = {
    service: new AuthService(new SqliteAuthStore(connection, workspaceKey(connection)), registry),
    registry,
    ancestorsOf: (elementId) => ancestorsOf(nodes, elementId),
    describe: (elementId) => {
      const node = nodes.find(elementId);
      return node === undefined ? undefined : { name: node.name, kind: node.kind };
    },
  };
  return {
    auth,
    tree: new CollectionService({ nodes, activity, clock, ids }),
    saved: new SavedRequestService({ nodes, contents, examples, activity, clock, ids }),
    examples: new ExampleService({ nodes, contents, examples, activity, clock, ids }),
    changelog,
    trash,
    search: new SearchService(new SqliteSearchIndex(connection)),
    findReplace: new FindReplaceService({ nodes, contents, changelog, clock }),
    recent: new SqliteRecentElements(connection),
    variableServices: {
      variables: new Variables(new SqliteScopeVariables(connection, () => randomUUID()), dynamicVariables),
      environments: new Environments({ store: new SqliteEnvironments(connection), newId: () => randomUUID() }),
      collectionOf: (elementId) => rootCollectionId(nodes, elementId),
      dynamic: () => dynamicVariables.list(),
    },
  };
}

/** The data key of the profile that owns a workspace. */
function workspaceKey(connection: Connection): WorkspaceKey {
  return (workspaceId) => {
    const row = connection.prepare('SELECT profile_id FROM workspace WHERE id = ?').get(workspaceId) as
      { profile_id: string } | undefined;
    const key = row === undefined ? undefined : dataKeys.get(row.profile_id);
    if (key === undefined) throw new Error('There is no open session to decrypt the authorization.');
    return key;
  };
}

/** The ids of the parents of an element, from the nearest up to the collection. */
function ancestorsOf(nodes: NodeRepository, elementId: string): string[] {
  const chain: string[] = [];
  for (let node = nodes.find(elementId); node?.parentId !== undefined; node = nodes.find(node.parentId)) {
    chain.push(node.parentId);
  }
  return chain;
}

/** What the owner of a profile manages (fields, password, recovery key, export, deletion), in the same database. */
export function createManageProfile(env: Env): ManageProfile {
  const connection = openConnection(databasePath(env));
  return new ManageProfile({
    profiles: new SqliteProfileRepository(connection),
    wrapper: new CryptoKeyWrapper(),
    hasher: new CryptoPasswordHasher(),
    clock,
    sessions: new SqliteProfileSessions(connection, newIds),
    data: new SqliteProfileData(connection),
    sealer: new CryptoArchiveSealer(),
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
    ...searchMigrations,
    ...networkMigrations,
    ...settingsMigrations,
    ...authMigrations,
  ]);
  const connection = openConnection(path);
  const ids = newIds;
  return new SessionService(
    {
      profiles: new SqliteProfileRepository(connection),
      mover: new SqliteGuestDataMover(connection, {
        ids,
        encrypted: [AUTH_ENCRYPTED_COLUMN, CERTIFICATE_ENCRYPTED_COLUMN, PROXY_ENCRYPTED_COLUMN],
      }),
      keys: dataKeys,
      hasher: new CryptoPasswordHasher(),
      wrapper: new CryptoKeyWrapper(),
      keychain,
      sessions: new SqliteProfileSessions(connection, ids),
      clock: { now: () => new Date() },
      ids,
    },
    processStartedAt,
  );
}
