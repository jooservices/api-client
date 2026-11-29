import { readFileSync, existsSync } from 'node:fs';
import type { KdfParams } from '@api-client/crypto';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  EndGuestSession,
  InvalidTransitionError,
  MemoryKeyStore,
  RecoverGuestSession,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileRepository,
  StartGuestSession,
  newGuestProfile,
  profileMigrations,
  transition,
  type Clock,
  type IdGenerator,
  type SessionEvent,
  type SessionState,
} from './index.js';

const FAST = (): KdfParams => ({ algorithm: 'scrypt', salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const ACCOUNTS = {
  hasher: new CryptoPasswordHasher(FAST),
  wrapper: new CryptoKeyWrapper(FAST),
  keychain: new FakeKeychain(),
};

const clockAt = (iso: string): Clock => ({ now: () => new Date(iso) });
const sequence = (): IdGenerator => {
  let n = 0;
  return { next: () => `p${String((n += 1))}` };
};

async function setup(): Promise<{
  repository: SqliteProfileRepository;
  keys: MemoryKeyStore;
  db: Awaited<ReturnType<typeof createTestDatabase>>;
}> {
  const db = await createTestDatabase(profileMigrations);
  return { repository: new SqliteProfileRepository(db.connection), keys: new MemoryKeyStore(), db };
}

describe('guest profile', () => {
  it('Given an id and a time, when a guest profile is created, then it is temporary', () => {
    expect(newGuestProfile('x', new Date('2026-11-28T10:00:00Z'))).toEqual({
      id: 'x',
      name: 'Guest',
      isTemporary: true,
      createdAt: '2026-11-28T10:00:00.000Z',
    });
  });
});

describe('session lifecycle', () => {
  const allowed: [SessionState, SessionEvent, SessionState][] = [
    ['start', 'startGuest', 'guest'],
    ['start', 'recoverGuest', 'guest'],
    ['start', 'signIn', 'signedIn'],
    ['guest', 'signIn', 'signedIn'],
    ['guest', 'endSession', 'ending'],
    ['signedIn', 'lock', 'locked'],
    ['signedIn', 'endSession', 'ending'],
    ['locked', 'unlock', 'signedIn'],
    ['locked', 'endSession', 'ending'],
    ['ending', 'ended', 'start'],
  ];

  it.each(allowed)('Given the state %s, when %s happens, then the state becomes %s', (state, event, next) => {
    expect(transition(state, event)).toBe(next);
  });

  it('Given an event that the state does not allow, when it happens, then it is rejected with both names', () => {
    expect(() => transition('guest', 'startGuest')).toThrow(InvalidTransitionError);
    expect(() => transition('start', 'ended')).toThrow('The event "ended" is not allowed in the state "start".');
  });
});

describe('guest session use cases', () => {
  it('Given a guest session is started, when its storage is inspected, then it is a temporary profile row and its key exists only in memory', async () => {
    const { repository, keys, db } = await setup();
    const profile = new StartGuestSession({
      profiles: repository,
      keys,
      clock: clockAt('2026-11-28T10:00:00Z'),
      ids: sequence(),
    }).execute();
    expect(db.connection.prepare('SELECT is_temporary AS t, name FROM profile WHERE id = ?').get(profile.id)).toEqual({
      t: 1,
      name: 'Guest',
    });
    expect(keys.has(profile.id)).toBe(true);
    expect(db.connection.prepare('SELECT count(*) AS n FROM profile_key').get()).toEqual({ n: 0 });
    db.dispose();
  });

  it('Given a discarded guest session with content, when the database files are scanned, then no plaintext of the content remains and the rows are gone', async () => {
    const { repository, keys, db } = await setup();
    db.connection.exec(
      'CREATE TABLE note (id INTEGER PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE, body TEXT)',
    );
    const profile = new StartGuestSession({
      profiles: repository,
      keys,
      clock: clockAt('2026-11-28T10:00:00Z'),
      ids: sequence(),
    }).execute();
    const marker = 'TOP-SECRET-GUEST-CONTENT-7f3a9c';
    db.connection.prepare('INSERT INTO note (profile_id, body) VALUES (?, ?)').run(profile.id, marker.repeat(20));
    new EndGuestSession({ profiles: repository, keys }).execute(profile.id);
    expect(db.connection.prepare('SELECT count(*) AS n FROM profile').get()).toEqual({ n: 0 });
    expect(db.connection.prepare('SELECT count(*) AS n FROM note').get()).toEqual({ n: 0 });
    expect(keys.has(profile.id)).toBe(false);
    for (const file of [db.path, `${db.path}-wal`]) {
      if (existsSync(file)) expect(readFileSync(file).includes(marker)).toBe(false);
    }
    db.dispose();
  });

  it('Given a permanent profile, when a delete of temporary profiles runs for its id, then it is kept', async () => {
    const { repository, db } = await setup();
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('keep', 'Ann', 0, '2026-01-01T00:00:00.000Z')",
      )
      .run();
    repository.deleteTemporary('keep');
    expect(db.connection.prepare('SELECT count(*) AS n FROM profile').get()).toEqual({ n: 1 });
    db.dispose();
  });

  it('Given sessions left by an earlier process, when the app starts, then only those older than the process are listed, oldest first', async () => {
    const { repository, keys, db } = await setup();
    const ids = sequence();
    new StartGuestSession({ profiles: repository, keys, clock: clockAt('2026-11-28T09:00:00Z'), ids }).execute();
    new StartGuestSession({ profiles: repository, keys, clock: clockAt('2026-11-28T09:30:00Z'), ids }).execute();
    new StartGuestSession({ profiles: repository, keys, clock: clockAt('2026-11-28T10:30:00Z'), ids }).execute();
    const recover = new RecoverGuestSession({ profiles: repository, keys });
    expect(recover.abandoned(new Date('2026-11-28T10:00:00Z')).map((p) => p.id)).toEqual(['p1', 'p2']);
    db.dispose();
  });

  it('Given abandoned sessions, when the user recovers, then the last one comes back with a new key and the older ones are deleted', async () => {
    const { repository, keys, db } = await setup();
    const ids = sequence();
    new StartGuestSession({ profiles: repository, keys, clock: clockAt('2026-11-28T09:00:00Z'), ids }).execute();
    new StartGuestSession({ profiles: repository, keys, clock: clockAt('2026-11-28T09:30:00Z'), ids }).execute();
    keys.clear('p2');
    const recovered = new RecoverGuestSession({ profiles: repository, keys }).recoverLast(
      new Date('2026-11-28T10:00:00Z'),
    );
    expect(recovered?.id).toBe('p2');
    expect(keys.has('p2')).toBe(true);
    expect(db.connection.prepare('SELECT id FROM profile').all()).toEqual([{ id: 'p2' }]);
    db.dispose();
  });

  it('Given no abandoned session, when recovery is asked, then nothing is returned', async () => {
    const { repository, keys, db } = await setup();
    expect(new RecoverGuestSession({ profiles: repository, keys }).recoverLast(new Date())).toBeUndefined();
    db.dispose();
  });

  it('Given abandoned sessions, when the user declines, then they are all deleted and counted', async () => {
    const { repository, keys, db } = await setup();
    const ids = sequence();
    new StartGuestSession({ profiles: repository, keys, clock: clockAt('2026-11-28T09:00:00Z'), ids }).execute();
    new StartGuestSession({ profiles: repository, keys, clock: clockAt('2026-11-28T09:10:00Z'), ids }).execute();
    expect(new RecoverGuestSession({ profiles: repository, keys }).decline(new Date('2026-11-28T10:00:00Z'))).toBe(2);
    expect(db.connection.prepare('SELECT count(*) AS n FROM profile').get()).toEqual({ n: 0 });
    db.dispose();
  });
});

describe('memory key store', () => {
  it('Given a generated key, when cleared, then it is gone and an unknown id is ignored', () => {
    const keys = new MemoryKeyStore();
    keys.generate('a');
    expect(keys.has('a')).toBe(true);
    keys.clear('a');
    keys.clear('unknown');
    expect(keys.has('a')).toBe(false);
  });
});

describe('session service', () => {
  const START = new Date('2026-11-28T10:00:00Z');

  async function service(createdAt = '2026-11-28T10:30:00Z'): Promise<{
    session: SessionService;
    db: Awaited<ReturnType<typeof createTestDatabase>>;
    keys: MemoryKeyStore;
    repository: SqliteProfileRepository;
  }> {
    const { repository, keys, db } = await setup();
    return {
      session: new SessionService(
        {
          profiles: repository,
          mover: new SqliteGuestDataMover(db.connection, { ids: sequence() }),
          keys,
          clock: clockAt(createdAt),
          ids: sequence(),
          ...ACCOUNTS,
        },
        START,
      ),
      db,
      keys,
      repository,
    };
  }

  it('Given a new process, when the session is read, then it is at the start with nothing to recover', async () => {
    const { session, db } = await service();
    expect(session.snapshot()).toEqual({ state: 'start', profile: undefined, abandoned: 0 });
    db.dispose();
  });

  it('Given a started guest session, when it is discarded, then the state returns to the start and the profile is gone', async () => {
    const { session, db } = await service();
    expect(session.startGuest()).toMatchObject({ state: 'guest', profile: { isTemporary: true } });
    expect(session.discard()).toEqual({ state: 'start', profile: undefined, abandoned: 0 });
    expect(db.connection.prepare('SELECT count(*) AS n FROM profile').get()).toEqual({ n: 0 });
    db.dispose();
  });

  it('Given a discard without a profile in a recovered empty session, when discarded, then nothing is deleted and no error is raised', async () => {
    const { session, db } = await service();
    session.recover();
    expect(session.discard().state).toBe('start');
    db.dispose();
  });

  it('Given a session already started, when a guest session is started again, then the transition is rejected', async () => {
    const { session, db } = await service();
    session.startGuest();
    expect(() => session.startGuest()).toThrow(InvalidTransitionError);
    db.dispose();
  });

  it('Given an abandoned session, when the app starts, then it is counted; recovering brings it back and declining deletes it', async () => {
    const left = await service('2026-11-28T09:00:00Z');
    left.session.startGuest();
    const again = new SessionService(
      {
        profiles: left.repository,
        mover: new SqliteGuestDataMover(left.db.connection, { ids: sequence() }),
        keys: left.keys,
        clock: clockAt('2026-11-28T10:30:00Z'),
        ids: sequence(),
        ...ACCOUNTS,
      },
      START,
    );
    expect(again.snapshot().abandoned).toBe(1);
    expect(again.recover()).toMatchObject({ state: 'guest', abandoned: 0, profile: { id: 'p1' } });
    const third = new SessionService(
      {
        profiles: left.repository,
        mover: new SqliteGuestDataMover(left.db.connection, { ids: sequence() }),
        keys: left.keys,
        clock: clockAt('2026-11-28T10:40:00Z'),
        ids: sequence(),
        ...ACCOUNTS,
      },
      new Date('2026-11-28T10:35:00Z'),
    );
    expect(third.snapshot().abandoned).toBe(1);
    expect(third.declineRecovery().abandoned).toBe(0);
    expect(left.db.connection.prepare('SELECT count(*) AS n FROM profile').get()).toEqual({ n: 0 });
    left.db.dispose();
  });
});
