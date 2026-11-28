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
import {
  defaultDatabasePath,
  migrate,
  normalizePlatform,
  openConnection,
  platformMigrations,
} from '@api-client/storage';
import { randomUUID } from 'node:crypto';

/** Opens the application database, applies the migrations and builds the session service. */
export async function createSession(env: Readonly<Record<string, string | undefined>>): Promise<SessionService> {
  const path = defaultDatabasePath({ platform: normalizePlatform(process.platform), home: homedir(), env });
  mkdirSync(dirname(path), { recursive: true });
  const processStartedAt = new Date();
  await migrate(path, [...platformMigrations, ...profileMigrations]);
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
