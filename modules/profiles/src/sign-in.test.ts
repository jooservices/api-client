import type { KdfParams } from '@api-client/crypto';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  InvalidTransitionError,
  MemoryKeyStore,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileRepository,
  backoffSeconds,
  profileMigrations,
  type IdGenerator,
  type SessionSnapshot,
  type StoredWrap,
} from './index.js';

const FAST = (): KdfParams => ({ algorithm: 'scrypt', salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const PASSWORD = 'correct horse battery';
const NEW_PASSWORD = 'another long password';
const FORM = { displayName: 'Ann', username: 'ann', password: PASSWORD };

class MovingClock {
  public current = new Date('2026-11-28T10:00:00Z');
  public now = (): Date => this.current;
  public advance(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }
}

const sequence = (): IdGenerator => {
  let n = 0;
  return { next: () => `u${String((n += 1))}` };
};

interface Rig {
  readonly db: Awaited<ReturnType<typeof createTestDatabase>>;
  readonly repository: SqliteProfileRepository;
  readonly keychain: FakeKeychain;
  readonly clock: MovingClock;
  readonly keys: MemoryKeyStore;
  /** A new application process over the same database (a restart). */
  readonly process: () => SessionService;
}

async function rig(): Promise<Rig> {
  const db = await createTestDatabase(profileMigrations);
  const repository = new SqliteProfileRepository(db.connection);
  const keychain = new FakeKeychain();
  const clock = new MovingClock();
  const keys = new MemoryKeyStore();
  const ids = sequence();
  const process = (): SessionService =>
    new SessionService(
      {
        profiles: repository,
        mover: new SqliteGuestDataMover(db.connection, { ids }),
        keys,
        clock,
        ids,
        hasher: new CryptoPasswordHasher(FAST),
        wrapper: new CryptoKeyWrapper(FAST),
        keychain,
      },
      clock.now(),
    );
  return { db, repository, keychain, clock, keys, process };
}

/** A profile that exists in the database and is signed out; returns its id and recovery key. */
async function existingProfile(session: SessionService, stay = false): Promise<{ id: string; recoveryKey: string }> {
  const created = await session.createProfile({ ...FORM, staySignedIn: stay });
  if (!created.ok || created.snapshot.profile === undefined) throw new Error('The profile was not created.');
  session.signOut();
  return { id: created.snapshot.profile.id, recoveryKey: created.recoveryKey };
}

function signedIn(outcome: { ok: boolean; snapshot?: SessionSnapshot }): SessionSnapshot {
  if (!outcome.ok || outcome.snapshot === undefined) throw new Error('The sign-in was refused.');
  return outcome.snapshot;
}

describe('backoff of failed attempts', () => {
  it.each([
    [0, 0],
    [4, 0],
    [5, 2],
    [6, 4],
    [7, 8],
    [10, 64],
    [13, 300],
    [40, 300],
  ])('Given %i wrong passwords in a row, when the delay is asked, then it is %i seconds', (failures, seconds) => {
    expect(backoffSeconds(failures)).toBe(seconds);
  });
});

describe('sign in', () => {
  it('Given a profile and its password, when signing in, then the session is signed in with the profile and its key in memory', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    const snapshot = signedIn(await session.signIn(id, PASSWORD));
    expect(snapshot).toMatchObject({ state: 'signedIn', profile: { id, name: 'Ann' }, staySignedIn: false });
    expect(r.keys.has(id)).toBe(true);
    r.db.dispose();
  });

  it('Given an unknown profile, when signing in, then it is refused as unknown', async () => {
    const r = await rig();
    expect(await r.process().signIn('nobody', PASSWORD)).toEqual({ ok: false, reason: 'unknown-profile' });
    r.db.dispose();
  });

  it('Given a session that is not at the start, when signing in, then the transition is rejected before any key is derived', async () => {
    const r = await rig();
    const session = r.process();
    session.startGuest();
    await expect(session.signIn('u1', PASSWORD)).rejects.toThrow(InvalidTransitionError);
    r.db.dispose();
  });

  it('Given wrong passwords, when five come in a row, then the fifth starts a delay and each further attempt is refused with a growing delay', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    for (let attempt = 1; attempt <= 4; attempt++) {
      expect(await session.signIn(id, 'wrong')).toEqual({
        ok: false,
        reason: 'wrong-password',
        failures: attempt,
        retryAfterSeconds: 0,
      });
    }
    expect(await session.signIn(id, 'wrong')).toEqual({
      ok: false,
      reason: 'wrong-password',
      failures: 5,
      retryAfterSeconds: 2,
    });
    expect(await session.signIn(id, PASSWORD)).toEqual({ ok: false, reason: 'delayed', retryAfterSeconds: 2 });
    r.clock.advance(1);
    expect(await session.signIn(id, PASSWORD)).toEqual({ ok: false, reason: 'delayed', retryAfterSeconds: 1 });
    r.clock.advance(1);
    expect(await session.signIn(id, 'wrong')).toEqual({
      ok: false,
      reason: 'wrong-password',
      failures: 6,
      retryAfterSeconds: 4,
    });
    r.clock.advance(4);
    expect(await session.signIn(id, 'wrong')).toEqual({
      ok: false,
      reason: 'wrong-password',
      failures: 7,
      retryAfterSeconds: 8,
    });
    r.db.dispose();
  });

  it('Given a delay, when the application restarts, then the delay still holds and a right password after it signs in and clears the counter', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const before = r.process();
    for (let attempt = 1; attempt <= 5; attempt++) await before.signIn(id, 'wrong');
    const after = r.process();
    expect(await after.signIn(id, PASSWORD)).toMatchObject({ ok: false, reason: 'delayed' });
    r.clock.advance(3);
    expect(signedIn(await after.signIn(id, PASSWORD)).state).toBe('signedIn');
    expect(r.repository.findPermanent(id)).toMatchObject({ failedAttempts: 0, lockedUntil: undefined });
    r.db.dispose();
  });
});

describe('password reset with the recovery key', () => {
  it('Given the recovery key, when a new password is set, then the profile opens, the new password works and the old one does not', async () => {
    const r = await rig();
    const { id, recoveryKey } = await existingProfile(r.process());
    const session = r.process();
    expect(signedIn(await session.resetPassword(id, recoveryKey, NEW_PASSWORD)).profile?.id).toBe(id);
    session.signOut();
    expect(await r.process().signIn(id, PASSWORD)).toMatchObject({ ok: false, reason: 'wrong-password' });
    expect(signedIn(await r.process().signIn(id, NEW_PASSWORD)).state).toBe('signedIn');
    r.db.dispose();
  });

  it('Given the recovery key typed in lower case and without dashes, when used, then it still fits', async () => {
    const r = await rig();
    const { id, recoveryKey } = await existingProfile(r.process());
    const typed = recoveryKey.replaceAll('-', '').toLowerCase();
    expect(signedIn(await r.process().resetPassword(id, typed, NEW_PASSWORD)).state).toBe('signedIn');
    r.db.dispose();
  });

  it('Given a wrong recovery key, a weak new password or an unknown profile, when resetting, then each is refused with its reason', async () => {
    const r = await rig();
    const { id, recoveryKey } = await existingProfile(r.process());
    const session = r.process();
    expect(await session.resetPassword(id, 'AAAA-BBBB', NEW_PASSWORD)).toEqual({
      ok: false,
      reason: 'wrong-recovery-key',
    });
    expect(await session.resetPassword(id, recoveryKey, 'short')).toMatchObject({ ok: false, reason: 'weak-password' });
    expect(await session.resetPassword('nobody', recoveryKey, NEW_PASSWORD)).toEqual({
      ok: false,
      reason: 'unknown-profile',
    });
    expect(session.snapshot().state).toBe('start');
    r.db.dispose();
  });

  it('Given a delayed profile, when its password is reset with the recovery key, then the delay is cleared', async () => {
    const r = await rig();
    const { id, recoveryKey } = await existingProfile(r.process());
    const session = r.process();
    for (let attempt = 1; attempt <= 5; attempt++) await session.signIn(id, 'wrong');
    expect(signedIn(await session.resetPassword(id, recoveryKey, NEW_PASSWORD)).state).toBe('signedIn');
    expect(r.repository.findPermanent(id)).toMatchObject({ failedAttempts: 0, lockedUntil: undefined });
    r.db.dispose();
  });
});

describe('lock, unlock and sign out', () => {
  it('Given a signed-in profile, when it is locked, then its key leaves memory and only the password opens it again', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    await session.signIn(id, PASSWORD);
    expect(session.lock()).toMatchObject({ state: 'locked', profile: { id } });
    expect(r.keys.has(id)).toBe(false);
    expect(await session.unlock('wrong')).toMatchObject({ ok: false, reason: 'wrong-password' });
    expect(signedIn(await session.unlock(PASSWORD)).state).toBe('signedIn');
    expect(r.keys.has(id)).toBe(true);
    r.db.dispose();
  });

  it('Given a locked profile with five wrong passwords, when unlocking, then the delay applies as for sign-in', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    await session.signIn(id, PASSWORD);
    session.lock();
    for (let attempt = 1; attempt <= 5; attempt++) await session.unlock('wrong');
    expect(await session.unlock(PASSWORD)).toMatchObject({ ok: false, reason: 'delayed' });
    r.db.dispose();
  });

  it('Given a state that does not allow it, when locking, unlocking or changing settings, then the call is rejected', async () => {
    const r = await rig();
    const session = r.process();
    expect(() => session.lock()).toThrow(InvalidTransitionError);
    await expect(session.unlock(PASSWORD)).rejects.toThrow(InvalidTransitionError);
    expect(() => session.signOut()).toThrow(InvalidTransitionError);
    expect(() => session.setAutoLock(5)).toThrow(InvalidTransitionError);
    await expect(session.setStaySignedIn(true)).rejects.toThrow(InvalidTransitionError);
    expect(() => {
      session.saveLayout('{}');
    }).toThrow(InvalidTransitionError);
    session.startGuest();
    expect(() => session.signOut()).toThrow(InvalidTransitionError);
    expect(() => session.setAutoLock(5)).toThrow(InvalidTransitionError);
    r.db.dispose();
  });

  it('Given a signed-in or locked profile, when signing out, then the key is wiped and the session is at the start', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    await session.signIn(id, PASSWORD);
    expect(session.signOut()).toEqual({ state: 'start', profile: undefined, abandoned: 0 });
    expect(r.keys.has(id)).toBe(false);
    await session.signIn(id, PASSWORD);
    session.lock();
    expect(session.signOut().state).toBe('start');
    r.db.dispose();
  });

  it('Given a profile that signed out, when another signs in, then it is a plain sign-in of the other profile', async () => {
    const r = await rig();
    const first = await existingProfile(r.process());
    const session = r.process();
    const second = await session.createProfile({
      displayName: 'Bob',
      username: 'bob',
      password: NEW_PASSWORD,
      staySignedIn: false,
    });
    if (!second.ok || second.snapshot.profile === undefined) throw new Error('not created');
    session.signOut();
    expect(signedIn(await session.signIn(first.id, PASSWORD)).profile?.id).toBe(first.id);
    session.signOut();
    expect(signedIn(await session.signIn(second.snapshot.profile.id, NEW_PASSWORD)).profile?.name).toBe('Bob');
    r.db.dispose();
  });
});

describe('stay signed in', () => {
  it('Given a profile created with stay signed in, when the application restarts, then it opens directly with its key from the keychain', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process(), true);
    const session = r.process();
    await session.signIn(id, PASSWORD);
    const restarted = r.process();
    r.keys.clear(id);
    expect(await restarted.resumeStaySignedIn()).toMatchObject({
      state: 'signedIn',
      profile: { id },
      staySignedIn: true,
    });
    expect(r.keys.has(id)).toBe(true);
    r.db.dispose();
  });

  it('Given stay signed in is turned on while signed in, when the application restarts, then the keychain entry opens the profile; turning it off removes the entry', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    await session.signIn(id, PASSWORD);
    const on = await session.setStaySignedIn(true);
    expect(on).toMatchObject({ ok: true, snapshot: { staySignedIn: true } });
    expect(r.db.connection.prepare("SELECT count(*) AS n FROM profile_key WHERE kind = 'device'").get()).toEqual({
      n: 1,
    });
    expect((await r.process().resumeStaySignedIn())?.profile?.id).toBe(id);
    const off = await session.setStaySignedIn(false);
    expect(off).toMatchObject({ ok: true, snapshot: { staySignedIn: false } });
    expect(r.db.connection.prepare("SELECT count(*) AS n FROM profile_key WHERE kind = 'device'").get()).toEqual({
      n: 0,
    });
    expect(await r.process().resumeStaySignedIn()).toBeUndefined();
    r.db.dispose();
  });

  it('Given no keychain, when stay signed in is asked for, then it is refused and nothing is stored', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    await session.signIn(id, PASSWORD);
    r.keychain.available = false;
    expect(await session.setStaySignedIn(true)).toEqual({ ok: false, reason: 'keychain-unavailable' });
    expect(session.snapshot().staySignedIn).toBe(false);
    expect(await r.process().resumeStaySignedIn()).toBeUndefined();
    r.db.dispose();
  });

  it('Given a locked session without its key, when stay signed in is turned on, then it is refused', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    await session.signIn(id, PASSWORD);
    r.keys.clear(id);
    expect(await session.setStaySignedIn(true)).toEqual({ ok: false, reason: 'keychain-unavailable' });
    r.db.dispose();
  });

  it('Given signing out, when the application restarts, then the profile is not opened directly', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process(), true);
    const session = r.process();
    await session.signIn(id, PASSWORD);
    session.signOut();
    expect(await r.process().resumeStaySignedIn()).toBeUndefined();
    await session.signIn(id, PASSWORD);
    expect((await r.process().resumeStaySignedIn())?.profile?.id).toBe(id);
    r.db.dispose();
  });

  it('Given a keychain entry that cannot be opened any more, when the application starts, then the entry is dropped and the start screen shows', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process(), true);
    r.repository.setDeviceWrap(id, 'not-from-this-keychain');
    expect(await r.process().resumeStaySignedIn()).toBeUndefined();
    expect(r.db.connection.prepare("SELECT count(*) AS n FROM profile_key WHERE kind = 'device'").get()).toEqual({
      n: 0,
    });
    r.db.dispose();
  });

  it('Given the keychain is unavailable or the session is not at the start, when resuming, then nothing opens', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process(), true);
    r.keychain.available = false;
    expect(await r.process().resumeStaySignedIn()).toBeUndefined();
    r.keychain.available = true;
    const busy = r.process();
    await busy.signIn(id, PASSWORD);
    expect(await busy.resumeStaySignedIn()).toBeUndefined();
    r.db.dispose();
  });

  it('Given two profiles that stay signed in, when the application restarts, then the one signed in last opens', async () => {
    const r = await rig();
    const first = await existingProfile(r.process(), true);
    const session = r.process();
    const second = await session.createProfile({
      displayName: 'Bob',
      username: 'bob',
      password: NEW_PASSWORD,
      staySignedIn: true,
    });
    if (!second.ok || second.snapshot.profile === undefined) throw new Error('not created');
    session.signOut();
    r.clock.advance(60);
    await session.signIn(first.id, PASSWORD);
    expect((await r.process().resumeStaySignedIn())?.profile?.id).toBe(first.id);
    r.db.dispose();
  });
});

describe('profile settings', () => {
  it('Given a signed-in profile, when the automatic lock is set and cleared, then the snapshot follows and the default is off', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    expect(signedIn(await session.signIn(id, PASSWORD)).autoLockMinutes).toBeUndefined();
    expect(session.setAutoLock(10).autoLockMinutes).toBe(10);
    expect(session.setAutoLock(undefined).autoLockMinutes).toBeUndefined();
    r.db.dispose();
  });

  it('Given a layout saved while signed in, when the profile signs in again, then the layout comes back', async () => {
    const r = await rig();
    const { id } = await existingProfile(r.process());
    const session = r.process();
    await session.signIn(id, PASSWORD);
    session.saveLayout('{"tabs":[1]}');
    session.signOut();
    expect(signedIn(await session.signIn(id, PASSWORD)).layout).toBe('{"tabs":[1]}');
    r.db.dispose();
  });
});

describe('key wrapping of the crypto adapter', () => {
  const wrapper = new CryptoKeyWrapper(FAST);

  it('Given wraps without the kind asked for, when unwrapping, then nothing is returned', () => {
    expect(wrapper.unwrap('recovery', 'x', [])).toBeUndefined();
  });

  it('Given a wrap that is damaged beyond a wrong secret, when unwrapping, then the error is not hidden', () => {
    const keys = wrapper.createKeys(PASSWORD);
    const damaged: StoredWrap[] = keys.wraps.map((wrap) => {
      const stored = JSON.parse(wrap.wrappedKey) as { nonce: string; tag: string; ciphertext: string };
      return { ...wrap, wrappedKey: JSON.stringify({ ...stored, nonce: 'AAAA' }) };
    });
    expect(() => wrapper.unwrap('password', PASSWORD, damaged)).toThrow();
  });

  it('Given a data key, when wrapped with a new password, then only the new password opens it', () => {
    const keys = wrapper.createKeys(PASSWORD);
    const wrap = wrapper.wrapPassword(keys.dataKey, NEW_PASSWORD);
    expect(wrapper.unwrap('password', NEW_PASSWORD, [wrap])?.equals(keys.dataKey)).toBe(true);
    expect(wrapper.unwrap('password', PASSWORD, [wrap])).toBeUndefined();
  });
});
