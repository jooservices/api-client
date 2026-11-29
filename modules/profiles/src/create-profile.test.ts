import { existsSync, readFileSync } from 'node:fs';
import { unwrapDataKey, type KdfParams, type WrappedKey } from '@api-client/crypto';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  CreateProfile,
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  InvalidTransitionError,
  MemoryKeyStore,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileRepository,
  checkProfileForm,
  newRecoveryKey,
  normalizeUsername,
  passwordProblem,
  passwordStrength,
  profileMigrations,
  recoverySecret,
  validateForm,
  type IdGenerator,
  type StoredWrap,
} from './index.js';

const FAST = (): KdfParams => ({ algorithm: 'scrypt', salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const hasher = new CryptoPasswordHasher(FAST);
const wrapper = new CryptoKeyWrapper(FAST);
const never = (username: string): boolean => username.length < 0;
const form = { displayName: 'Ann', username: 'ann', password: 'correct horse battery' };

const sequence = (): IdGenerator => {
  let n = 0;
  return { next: () => `u${String((n += 1))}` };
};

async function setup(): Promise<{
  db: Awaited<ReturnType<typeof createTestDatabase>>;
  repository: SqliteProfileRepository;
  create: CreateProfile;
}> {
  const db = await createTestDatabase(profileMigrations);
  const repository = new SqliteProfileRepository(db.connection);
  const create = new CreateProfile({
    profiles: repository,
    hasher,
    wrapper,
    clock: { now: () => new Date('2026-11-28T10:00:00Z') },
    ids: sequence(),
  });
  return { db, repository, create };
}

function unwrap(wrap: StoredWrap, secret: string): Buffer {
  const stored = JSON.parse(wrap.wrappedKey) as { nonce: string; tag: string; ciphertext: string };
  const wrapped: WrappedKey = {
    params: JSON.parse(wrap.kdfParams) as KdfParams,
    sealed: {
      nonce: Buffer.from(stored.nonce, 'base64'),
      tag: Buffer.from(stored.tag, 'base64'),
      ciphertext: Buffer.from(stored.ciphertext, 'base64'),
    },
  };
  return unwrapDataKey(wrapped, secret);
}

describe('username rules', () => {
  it('Given a username with spaces and capitals, when normalized, then it is trimmed and lower case', () => {
    expect(normalizeUsername('  Ann.Lee ')).toBe('ann.lee');
  });

  it('Given usernames, when validated, then too short, too long and unusual characters are refused and an existing one is refused case-insensitively', () => {
    const check = (username: string, taken = never) => validateForm({ ...form, username }, taken).username;
    expect(check('an')).toBeDefined();
    expect(check('a'.repeat(33))).toBeDefined();
    expect(check('ann lee')).toBeDefined();
    expect(check('Ann.Lee_1-x')).toBeUndefined();
    expect(check('ANN', (normalized) => normalized === 'ann')).toBe('This username is already used.');
  });
});

describe('password policy', () => {
  it('Given passwords, when checked, then under 8 characters is refused and 128 and more characters are accepted', () => {
    expect(passwordProblem('short')).toBe('Use at least 8 characters.');
    expect(passwordProblem('x'.repeat(8))).toBeUndefined();
    expect(passwordProblem('x'.repeat(128))).toBeUndefined();
    expect(passwordProblem('x'.repeat(1025))).toBe('Use at most 1024 characters.');
  });

  it('Given passwords of growing quality, when scored, then the strength grows from 0 to 4 and repetition does not count', () => {
    expect(passwordStrength('')).toBe(0);
    expect(passwordStrength('aaaaaaaa')).toBe(0);
    expect(passwordStrength('abcdefgh')).toBe(1);
    expect(passwordStrength('abcdefghijkl')).toBe(2);
    expect(passwordStrength('Abcdefg1hijk')).toBe(3);
    expect(passwordStrength('Abcdefg1hijk!mnopqr')).toBe(4);
  });
});

describe('form validation', () => {
  it('Given an empty name, a bad avatar and a valid form, when validated, then each reason is given and a valid form has none', () => {
    expect(validateForm({ ...form, displayName: '  ' }, never).displayName).toBe('Enter a display name.');
    expect(validateForm({ ...form, avatar: 'http://x/a.png' }, never).avatar).toBe('Use a small image.');
    expect(validateForm({ ...form, avatar: `data:image/png;base64,${'A'.repeat(70_000)}` }, never).avatar).toBe(
      'Use a small image.',
    );
    expect(validateForm({ ...form, avatar: 'data:image/png;base64,AAAA' }, never)).toEqual({});
  });
});

describe('credentials', () => {
  it('Given a recovery key, when generated, then it is 32 base32 characters in groups of four and different each time', () => {
    const key = newRecoveryKey();
    expect(key).toMatch(/^([A-Z2-7]{4}-){7}[A-Z2-7]{4}$/);
    expect(newRecoveryKey()).not.toBe(key);
    expect(recoverySecret(key.toLowerCase())).toBe(key.replaceAll('-', ''));
  });

  it('Given a password hash, when verified, then the right password passes, a wrong one fails and the hash does not contain the password', () => {
    const hash = hasher.hash('correct horse battery');
    expect(hasher.verify('correct horse battery', hash)).toBe(true);
    expect(hasher.verify('wrong password here', hash)).toBe(false);
    expect(hash).not.toContain('correct horse');
  });

  it('Given the default parameters, when hashing, then the hash is made with the platform key derivation', () => {
    const hash = JSON.parse(new CryptoPasswordHasher().hash('another password')) as { params: KdfParams };
    expect(['argon2id', 'scrypt']).toContain(hash.params.algorithm);
  });
});

describe('CreateProfile', () => {
  it('Given a valid form, when submitted, then the profile is stored with a slow hash and the data key wrapped by the password and by the recovery key only', async () => {
    const { db, create } = await setup();
    const result = create.execute({ ...form, staySignedIn: true });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected success');
    const password = db.connection
      .prepare("SELECT kdf_params AS kdfParams, wrapped_key AS wrappedKey FROM profile_key WHERE kind = 'password'")
      .get() as Omit<StoredWrap, 'kind'>;
    const recovery = db.connection
      .prepare("SELECT kdf_params AS kdfParams, wrapped_key AS wrappedKey FROM profile_key WHERE kind = 'recovery'")
      .get() as Omit<StoredWrap, 'kind'>;
    expect(unwrap({ kind: 'password', ...password }, form.password).equals(result.dataKey)).toBe(true);
    expect(unwrap({ kind: 'recovery', ...recovery }, recoverySecret(result.recoveryKey)).equals(result.dataKey)).toBe(
      true,
    );
    expect(() => unwrap({ kind: 'password', ...password }, 'wrong password')).toThrow();
    const row = db.connection.prepare('SELECT password_hash AS hash, stay_signed_in AS stay FROM profile').get() as {
      hash: string;
      stay: number;
    };
    expect(row.stay).toBe(1);
    expect(hasher.verify(form.password, row.hash)).toBe(true);
    db.connection.pragma('wal_checkpoint(TRUNCATE)');
    for (const file of [db.path, `${db.path}-wal`]) {
      if (!existsSync(file)) continue;
      const bytes = readFileSync(file);
      expect(bytes.includes(result.dataKey)).toBe(false);
      expect(bytes.includes(form.password)).toBe(false);
      expect(bytes.includes(result.recoveryKey)).toBe(false);
    }
    db.dispose();
  });

  it('Given profiles, when created, then the first is the default and listed first, and a username used in another case is refused', async () => {
    const { db, repository, create } = await setup();
    create.execute({ ...form, staySignedIn: false });
    const second = create.execute({
      ...form,
      displayName: 'Bob',
      username: 'Bob',
      avatar: 'data:image/png;base64,AAAA',
      staySignedIn: false,
    });
    expect(second.ok).toBe(true);
    expect(repository.listPermanent().map((p) => [p.username, p.isDefault, p.avatar])).toEqual([
      ['ann', true, undefined],
      ['bob', false, 'data:image/png;base64,AAAA'],
    ]);
    const duplicate = create.execute({ ...form, username: 'ANN', staySignedIn: false });
    expect(duplicate).toEqual({ ok: false, errors: { username: 'This username is already used.' } });
    expect(repository.usernameExists('ann')).toBe(true);
    expect(repository.usernameExists('nobody')).toBe(false);
    db.dispose();
  });

  it('Given guest sessions and profiles, when profiles are listed, then guests are not included', async () => {
    const { db, repository, create } = await setup();
    repository.createTemporary({ id: 'g', name: 'Guest', isTemporary: true, createdAt: '2026-11-28T10:00:00.000Z' });
    create.execute({ ...form, staySignedIn: false });
    expect(repository.listPermanent()).toHaveLength(1);
    db.dispose();
  });

  it('Given a form while typing, when checked, then the reasons and the strength come back together', async () => {
    const { db, repository } = await setup();
    expect(checkProfileForm(repository, { ...form, password: 'abc' })).toEqual({
      errors: { password: 'Use at least 8 characters.' },
      strength: 0,
    });
    db.dispose();
  });
});

describe('SessionService.createProfile', () => {
  async function service(): Promise<{
    session: SessionService;
    keys: MemoryKeyStore;
    db: Awaited<ReturnType<typeof createTestDatabase>>;
  }> {
    const db = await createTestDatabase(profileMigrations);
    const keys = new MemoryKeyStore();
    const session = new SessionService(
      {
        profiles: new SqliteProfileRepository(db.connection),
        mover: new SqliteGuestDataMover(db.connection, { ids: sequence() }),
        keys,
        hasher,
        wrapper,
        keychain: new FakeKeychain(),
        clock: { now: () => new Date('2026-11-28T10:30:00Z') },
        ids: sequence(),
      },
      new Date('2026-11-28T10:00:00Z'),
    );
    return { session, keys, db };
  }

  it('Given a valid form, when a profile is created, then the session is signed in, the key is in memory and the recovery key is returned once', async () => {
    const { session, keys, db } = await service();
    const result = await session.createProfile({ ...form, staySignedIn: false });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected success');
    expect(result.snapshot).toMatchObject({ state: 'signedIn', profile: { username: 'ann', isDefault: true } });
    expect(result.recoveryKey).toMatch(/^[A-Z2-7-]{39}$/);
    expect(keys.has('u1')).toBe(true);
    expect(session.listProfiles().map((p) => p.username)).toEqual(['ann']);
    db.dispose();
  });

  it('Given an invalid form, when submitted, then the reasons return and the session does not change', async () => {
    const { session, db } = await service();
    expect(await session.createProfile({ ...form, password: 'x', staySignedIn: false })).toEqual({
      ok: false,
      errors: { password: 'Use at least 8 characters.' },
    });
    expect(session.snapshot().state).toBe('start');
    expect(session.checkForm({ ...form }).errors).toEqual({});
    db.dispose();
  });

  it('Given a signed-in session, when another profile is created, then it is rejected before anything is stored', async () => {
    const { session, db } = await service();
    await session.createProfile({ ...form, staySignedIn: false });
    await expect(session.createProfile({ ...form, username: 'bob', staySignedIn: false })).rejects.toThrow(
      InvalidTransitionError,
    );
    expect(session.listProfiles()).toHaveLength(1);
    db.dispose();
  });
});
