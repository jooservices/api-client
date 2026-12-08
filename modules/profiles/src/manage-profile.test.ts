import { existsSync, readFileSync } from 'node:fs';
import { decryptField, encryptField, type KdfParams } from '@api-client/crypto';
import { authMigrations } from '@api-client/auth/adapters';
import { networkMigrations } from '@api-client/network/adapters';
import { settingsMigrations } from '@api-client/settings/adapters';
import { requestMigrations } from '@api-client/requests/adapters';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { workspaceMigrations } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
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
  decodeArchive,
  encodeArchive,
  profileMigrations,
  validateEdit,
  type IdGenerator,
  type ProfileData,
  type ProfileDataStore,
  type SessionSnapshot,
} from './index.js';

const FAST = (): KdfParams => ({ algorithm: 'scrypt', salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const PASSWORD = 'correct horse battery';
const NEXT = 'another long password';
const FORM = { displayName: 'Ann', username: 'ann', password: PASSWORD, staySignedIn: false };
const MIGRATIONS = [
  ...profileMigrations,
  ...requestMigrations,
  ...workspaceMigrations,
  ...networkMigrations,
  ...authMigrations,
  ...settingsMigrations,
];
const AT = '2026-11-29T09:00:00.000Z';

class MovingClock {
  public current = new Date('2026-11-29T09:00:00Z');
  public now = (): Date => this.current;
  public advance(seconds: number): void {
    this.current = new Date(this.current.getTime() + seconds * 1000);
  }
}

const sequence = (prefix: string): IdGenerator => {
  let n = 0;
  return { next: () => `${prefix}${String((n += 1))}` };
};

type Db = Awaited<ReturnType<typeof createTestDatabase>>;

interface Rig {
  readonly db: Db;
  readonly clock: MovingClock;
  readonly keys: MemoryKeyStore;
  readonly repository: SqliteProfileRepository;
  readonly sessions: SqliteProfileSessions;
  readonly manage: ManageProfile;
  readonly session: SessionService;
  readonly wrapper: CryptoKeyWrapper;
  /** A new application process over the same database. */
  readonly restart: () => SessionService;
}

async function rig(prefix = 'a', store?: (db: Db) => ProfileDataStore): Promise<Rig> {
  const db = await createTestDatabase(MIGRATIONS);
  const clock = new MovingClock();
  const keys = new MemoryKeyStore();
  const ids = sequence(prefix);
  const repository = new SqliteProfileRepository(db.connection);
  const sessions = new SqliteProfileSessions(db.connection, sequence(`${prefix}s`));
  const wrapper = new CryptoKeyWrapper(FAST);
  const hasher = new CryptoPasswordHasher(FAST);
  const manage = new ManageProfile({
    profiles: repository,
    wrapper,
    hasher,
    clock,
    sessions,
    data: store?.(db) ?? new SqliteProfileData(db.connection),
    sealer: new CryptoArchiveSealer(),
  });
  const build = (): SessionService =>
    new SessionService(
      {
        profiles: repository,
        mover: new SqliteGuestDataMover(db.connection, { ids }),
        keys,
        hasher,
        wrapper,
        keychain: new FakeKeychain(),
        sessions,
        clock,
        ids,
      },
      clock.now(),
    );
  return { db, clock, keys, repository, sessions, manage, session: build(), wrapper, restart: build };
}

interface Created {
  readonly id: string;
  readonly recoveryKey: string;
}

async function createAnn(r: Rig, form = FORM): Promise<Created> {
  const created = await r.session.createProfile(form);
  if (!created.ok || created.snapshot.profile === undefined) throw new Error('The profile was not created.');
  return { id: created.snapshot.profile.id, recoveryKey: created.recoveryKey };
}

/** A workspace with a collection, a request with content, a document and a history entry for the profile. */
function seed(db: Db, profileId: string, marker = 'plain'): void {
  const c = db.connection;
  c.prepare(
    `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at)
     VALUES ('ws-home', ?, 'Home', '', 'blank', 0, '[]', ?, ?)`,
  ).run(profileId, AT, AT);
  c.prepare(
    `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, created_at, modified_at)
     VALUES ('n-api', 'ws-home', NULL, 'collection', 'API', 0, '', '[]', '', ?, ?),
            ('n-req', 'ws-home', 'n-api', 'request', 'List', 0, '', '[]', '', ?, ?)`,
  ).run(AT, AT, AT, AT);
  c.prepare(
    "INSERT INTO workspace_document (id, workspace_id, title, body, pinned, created_at) VALUES ('n-doc', 'ws-home', 'Notes', ?, 0, ?)",
  ).run(`body ${marker}`, AT);
  c.prepare("INSERT INTO workspace_activity (workspace_id, text, at) VALUES ('ws-home', 'created', ?)").run(AT);
  c.prepare(
    "INSERT INTO header_preset (id, profile_id, name, headers, created_at) VALUES ('hp', ?, 'JSON', '[]', ?)",
  ).run(profileId, AT);
  c.prepare("INSERT INTO custom_method (profile_id, name, created_at) VALUES (?, 'PURGE', ?)").run(profileId, AT);
}

const count = (db: Db, sql: string, ...params: string[]): number =>
  (db.connection.prepare(sql).get(...params) as { n: number }).n;

/** Every table and column of the schema that holds the value as text. */
function occurrences(db: Db, value: string): string[] {
  const tables = db.connection
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as { name: string }[];
  return tables.flatMap(({ name }) =>
    (db.connection.prepare('SELECT name FROM pragma_table_info(?)').all(name) as { name: string }[])
      .filter(({ name: column }) => count(db, `SELECT count(*) AS n FROM "${name}" WHERE "${column}" = ?`, value) > 0)
      .map(({ name: column }) => `${name}.${column}`),
  );
}

describe('editing a profile', () => {
  it('Given a profile, when its fields are edited, then the display name, username, avatar and about text are stored', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    const result = r.manage.update(id, {
      displayName: ' Ann Lee ',
      username: 'Ann.Lee',
      avatar: 'data:image/png;base64,AAAA',
      about: ' Tests APIs. ',
    });
    expect(result).toMatchObject({
      ok: true,
      profile: { name: 'Ann Lee', username: 'ann.lee', avatar: 'data:image/png;base64,AAAA', about: 'Tests APIs.' },
    });
    expect(r.repository.findPermanent(id)?.profile.about).toBe('Tests APIs.');
    r.db.dispose();
  });

  it('Given a username of another profile, an invalid one or a long about text, when edited, then each field has its reason', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    r.session.signOut();
    await r.session.createProfile({ ...FORM, displayName: 'Bob', username: 'bob' });
    const result = r.manage.update(id, { displayName: '', username: 'bob', avatar: 'nope', about: 'x'.repeat(501) });
    expect(result).toMatchObject({
      ok: false,
      errors: {
        displayName: expect.any(String) as string,
        username: 'This username is already used.',
        avatar: 'Use a small image.',
        about: expect.any(String) as string,
      },
    });
    expect(r.manage.update(id, { displayName: 'Ann', username: 'a!' })).toMatchObject({
      ok: false,
      errors: { username: expect.any(String) as string },
    });
    r.db.dispose();
  });

  it('Given the own username, when the profile is saved without changing it, then it is accepted and an empty about text clears it', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    expect(r.manage.update(id, { displayName: 'Ann', username: 'ann' })).toMatchObject({ ok: true });
    expect(r.repository.findPermanent(id)?.profile.about).toBe(undefined);
    expect(validateEdit({ displayName: 'Ann', username: 'ann' }, () => false)).toEqual({});
    r.db.dispose();
  });
});

describe('reloading the profile', () => {
  it('Given the signed in profile no longer exists, when the session reloads it, then it fails instead of showing stale fields', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    r.db.connection.pragma('foreign_keys = OFF');
    r.db.connection.prepare('DELETE FROM profile WHERE id = ?').run(id);
    expect(() => r.session.reloadProfile()).toThrow('The profile no longer exists.');
    r.db.dispose();
  });
});

describe('changing the password', () => {
  it('Given the current password, when it is changed, then only the data key wrap changes and the profile opens with the new password', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    const before = r.repository.findPermanent(id);
    const open = (password: string, stored: typeof before): Buffer =>
      r.wrapper.unwrap('password', password, stored?.wraps ?? []) ?? Buffer.alloc(0);
    const where = { table: 't', column: 'c', rowId: '1' };
    const dataKey = open(PASSWORD, before);
    const ciphertext = encryptField(dataKey, 'secret value', where);
    expect(r.manage.changePassword(id, PASSWORD, NEXT)).toEqual({ ok: true });
    const after = r.repository.findPermanent(id);
    expect(after?.wraps.find((w) => w.kind === 'recovery')).toEqual(before?.wraps.find((w) => w.kind === 'recovery'));
    expect(open(PASSWORD, after).length).toBe(0);
    const reopened = open(NEXT, after);
    expect(reopened.equals(dataKey)).toBe(true);
    expect(decryptField(reopened, ciphertext, where)).toBe('secret value');
    r.session.signOut();
    expect(await r.session.signIn(id, NEXT)).toMatchObject({ ok: true });
    r.db.dispose();
  });

  it('Given a wrong current password or a weak new one, when it is changed, then nothing changes and the wrong password is counted', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    expect(r.manage.changePassword(id, 'not the password', NEXT)).toMatchObject({
      ok: false,
      reason: 'wrong-password',
      failures: 1,
    });
    expect(r.manage.changePassword(id, PASSWORD, 'short')).toMatchObject({ ok: false, reason: 'weak-password' });
    expect(r.manage.changePassword('unknown', PASSWORD, NEXT)).toMatchObject({ ok: false, reason: 'unknown-profile' });
    expect(r.wrapper.unwrap('password', PASSWORD, r.repository.findPermanent(id)?.wraps ?? [])).toBeDefined();
    r.db.dispose();
  });
});

describe('regenerating the recovery key', () => {
  it('Given the password, when the key is regenerated, then a new key is returned and the old one stops working', async () => {
    const r = await rig();
    const { id, recoveryKey } = await createAnn(r);
    const fresh = r.manage.regenerateRecoveryKey(id, PASSWORD);
    expect(fresh.ok).toBe(true);
    const newKey = fresh.ok ? fresh.recoveryKey : '';
    expect(newKey).not.toBe(recoveryKey);
    r.session.signOut();
    expect(await r.session.resetPassword(id, recoveryKey, NEXT)).toMatchObject({
      ok: false,
      reason: 'wrong-recovery-key',
    });
    expect(await r.session.resetPassword(id, newKey, NEXT)).toMatchObject({ ok: true });
    r.db.dispose();
  });

  it('Given a wrong password, when the key is regenerated, then it is refused and the old key still works', async () => {
    const r = await rig();
    const { id, recoveryKey } = await createAnn(r);
    expect(r.manage.regenerateRecoveryKey(id, 'wrong password')).toMatchObject({ ok: false, reason: 'wrong-password' });
    r.session.signOut();
    expect(await r.session.resetPassword(id, recoveryKey, NEXT)).toMatchObject({ ok: true });
    r.db.dispose();
  });
});

describe('deleting a profile', () => {
  it('Given the username typed and the password, when the profile is deleted, then no row with its id is left and the content is gone from the files', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    seed(r.db, id, 'UNIQUE-MARKER-4f1c9a');
    r.manage.exportArchive(id, PASSWORD);
    expect(occurrences(r.db, id).length).toBeGreaterThan(3);
    expect(r.manage.remove(id, ' ANN ', PASSWORD)).toEqual({ ok: true });
    expect(occurrences(r.db, id)).toEqual([]);
    expect(occurrences(r.db, 'ws-home')).toEqual([]);
    for (const file of [r.db.path, `${r.db.path}-wal`]) {
      if (existsSync(file)) expect(readFileSync(file).includes('UNIQUE-MARKER-4f1c9a')).toBe(false);
    }
    r.db.dispose();
  });

  it('Given a username that does not match, a wrong password or an unknown profile, when deleted, then nothing is deleted', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    expect(r.manage.remove(id, 'bob', PASSWORD)).toEqual({ ok: false, reason: 'username-mismatch' });
    expect(r.manage.remove(id, 'ann', 'wrong password')).toMatchObject({ ok: false, reason: 'wrong-password' });
    expect(r.manage.remove('unknown', 'ann', PASSWORD)).toEqual({ ok: false, reason: 'unknown-profile' });
    expect(r.repository.findPermanent(id)).toBeDefined();
    r.db.dispose();
  });

  it('Given a deleted profile in the window, when the session is told, then it returns to the start without a profile or key', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    r.manage.remove(id, 'ann', PASSWORD);
    expect(r.session.afterProfileRemoved()).toMatchObject({ state: 'start', profile: undefined });
    expect(r.keys.has(id)).toBe(false);
    expect(r.session.windowSessionId()).toBe(undefined);
    r.db.dispose();
  });
});

describe('exporting and importing a profile', () => {
  it('Given an exported profile, when it is imported on another installation with the password, then the profile and its content are recreated and it signs in', async () => {
    const source = await rig('s');
    const { id } = await createAnn(source);
    seed(source.db, id);
    const exported = source.manage.exportArchive(id, PASSWORD);
    expect(exported).toMatchObject({ ok: true, fileName: 'ann.apiclient-profile' });
    const text = exported.ok ? exported.text : '';
    expect(text).not.toContain('Notes');
    const other = await rig('o');
    const imported = other.manage.importArchive(text, PASSWORD);
    expect(imported).toMatchObject({ ok: true, profile: { id, username: 'ann', isDefault: true } });
    expect(count(other.db, "SELECT count(*) AS n FROM collection_node WHERE workspace_id = 'ws-home'")).toBe(2);
    expect(count(other.db, "SELECT count(*) AS n FROM workspace_document WHERE title = 'Notes'")).toBe(1);
    expect(count(other.db, 'SELECT count(*) AS n FROM header_preset')).toBe(1);
    expect(count(other.db, 'SELECT count(*) AS n FROM profile_session')).toBe(0);
    expect(await other.session.signIn(id, PASSWORD)).toMatchObject({ ok: true });
    source.db.dispose();
    other.db.dispose();
  });

  it('Given an archive, when it is imported with a wrong password, as a damaged file or with a changed body, then it is refused', async () => {
    const source = await rig('s');
    const { id } = await createAnn(source);
    const exported = source.manage.exportArchive(id, PASSWORD);
    const text = exported.ok ? exported.text : '';
    const other = await rig('o');
    expect(other.manage.importArchive(text, 'wrong password')).toEqual({ ok: false, reason: 'wrong-password' });
    expect(other.manage.importArchive('not json', PASSWORD)).toEqual({ ok: false, reason: 'invalid-archive' });
    expect(other.manage.importArchive('{"format":"other"}', PASSWORD)).toEqual({
      ok: false,
      reason: 'invalid-archive',
    });
    const archive = decodeArchive(text);
    const changed = encodeArchive(archive?.wraps ?? [], {
      ...(archive?.sealed ?? { nonce: '', tag: '', ciphertext: '' }),
      ciphertext: 'AAAA',
    });
    expect(other.manage.importArchive(changed, PASSWORD)).toEqual({ ok: false, reason: 'invalid-archive' });
    source.db.dispose();
    other.db.dispose();
  });

  it('Given an archive whose username or id exists here, when it is imported, then it is refused for that reason', async () => {
    const source = await rig('s');
    const { id } = await createAnn(source);
    const text = (source.manage.exportArchive(id, PASSWORD) as { text: string }).text;
    expect(source.manage.importArchive(text, PASSWORD)).toEqual({ ok: false, reason: 'username-taken' });
    const other = await rig('o');
    expect(other.manage.importArchive(text, PASSWORD)).toMatchObject({ ok: true });
    other.db.connection.prepare("UPDATE profile SET username = 'zed' WHERE id = ?").run(id);
    expect(other.manage.importArchive(text, PASSWORD)).toEqual({ ok: false, reason: 'already-exists' });
    source.db.dispose();
    other.db.dispose();
  });

  it('Given an archive with a table or column this version does not know, when it is imported, then it is refused and nothing is written', async () => {
    const source = await rig('s');
    const { id } = await createAnn(source);
    const sealer = new CryptoArchiveSealer();
    const wraps = source.repository.findPermanent(id)?.wraps ?? [];
    const dataKey = source.wrapper.unwrap('password', PASSWORD, wraps) ?? Buffer.alloc(32);
    const base = new SqliteProfileData(source.db.connection).read(id);
    const pack = (data: ProfileData): string => encodeArchive(wraps, sealer.seal(dataKey, JSON.stringify(data)));
    const other = await rig('o');
    expect(other.manage.importArchive(pack({ tables: { ...base.tables, ghost: [{ a: 1 }] } }), PASSWORD)).toEqual({
      ok: false,
      reason: 'invalid-archive',
    });
    const row = { ...(base.tables['profile']?.[0] ?? {}), ghost: 1 };
    expect(other.manage.importArchive(pack({ tables: { ...base.tables, profile: [row] } }), PASSWORD)).toEqual({
      ok: false,
      reason: 'invalid-archive',
    });
    expect(other.manage.importArchive(pack({ tables: {} }), PASSWORD)).toEqual({
      ok: false,
      reason: 'invalid-archive',
    });
    expect(other.manage.importArchive(encodeArchive(wraps, sealer.seal(dataKey, '"text"')), PASSWORD)).toEqual({
      ok: false,
      reason: 'invalid-archive',
    });
    expect(other.manage.importArchive(encodeArchive(wraps, sealer.seal(dataKey, 'not json')), PASSWORD)).toEqual({
      ok: false,
      reason: 'invalid-archive',
    });
    expect(count(other.db, 'SELECT count(*) AS n FROM profile')).toBe(0);
    source.db.dispose();
    other.db.dispose();
  });

  it('Given a profile with blobs and a second profile on the installation, when archived and restored, then bytes survive and the imported profile is not the default', async () => {
    const source = await rig('s');
    const { id } = await createAnn(source);
    source.db.connection.exec(
      'CREATE TABLE blob_note (id INTEGER PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE, data BLOB)',
    );
    source.db.connection
      .prepare('INSERT INTO blob_note (profile_id, data) VALUES (?, ?)')
      .run(id, Buffer.from([0, 1, 2, 255]));
    const text = (source.manage.exportArchive(id, PASSWORD) as { text: string }).text;
    const other = await rig('o');
    other.db.connection.exec(
      'CREATE TABLE blob_note (id INTEGER PRIMARY KEY, profile_id TEXT NOT NULL REFERENCES profile (id) ON DELETE CASCADE, data BLOB)',
    );
    await other.session.createProfile({ ...FORM, displayName: 'Bob', username: 'bob' });
    expect(other.manage.importArchive(text, PASSWORD)).toMatchObject({ ok: true, profile: { isDefault: false } });
    const bytes = (other.db.connection.prepare('SELECT data FROM blob_note').get() as { data: Buffer }).data;
    expect([...bytes]).toEqual([0, 1, 2, 255]);
    source.db.dispose();
    other.db.dispose();
  });
});

describe('sessions of a profile', () => {
  it('Given a signed in profile, when sessions are listed, then this window is listed and a command-line session of another process too; ending works only for its own sessions', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    const window = r.session.windowSessionId();
    expect(window).toBeDefined();
    const cli = r.sessions.begin(id, 'cli', 'apiclient on build-box', r.clock.now());
    expect(r.manage.sessionsOf(id).map((s) => [s.kind, s.label])).toEqual([
      ['window', 'This window'],
      ['cli', 'apiclient on build-box'],
    ]);
    expect(r.manage.endSession(id, cli)).toBe(true);
    expect(r.manage.endSession(id, cli)).toBe(false);
    expect(r.manage.endSession(id, 'unknown')).toBe(false);
    expect(r.manage.sessionsOf(id)).toHaveLength(1);
    r.session.signOut();
    expect(r.manage.sessionsOf(id)).toEqual([]);
    expect(r.session.windowSessionId()).toBe(undefined);
    r.db.dispose();
  });

  it('Given a window session left by an earlier process, when the application starts again, then it is ended; locking and unlocking keep one session', async () => {
    const r = await rig();
    const { id } = await createAnn(r);
    r.session.lock();
    expect(await r.session.unlock(PASSWORD)).toMatchObject({ ok: true });
    expect(r.manage.sessionsOf(id)).toHaveLength(1);
    r.clock.advance(60);
    const again = r.restart();
    expect(again.snapshot().state).toBe('start');
    expect(r.manage.sessionsOf(id)).toEqual([]);
    const snapshot: SessionSnapshot = (await again.signIn(id, PASSWORD)) as unknown as SessionSnapshot;
    expect(snapshot).toBeDefined();
    expect(r.manage.sessionsOf(id)).toHaveLength(1);
    r.db.dispose();
  });
});
