import { decryptField, encryptField, generateDataKey, type KdfParams } from '@api-client/crypto';
import { AUTH_ENCRYPTED_COLUMN, SqliteAuthStore, authMigrations } from '@api-client/auth/adapters';
import {
  CERTIFICATE_ENCRYPTED_COLUMN,
  PROXY_ENCRYPTED_COLUMN,
  SqliteCertificateRepository,
  SqliteProxyCredentialRepository,
  networkMigrations,
} from '@api-client/network/adapters';
import { settingsMigrations } from '@api-client/settings/adapters';
import { requestMigrations } from '@api-client/requests/adapters';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { workspaceMigrations } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import {
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  InvalidTransitionError,
  MemoryKeyStore,
  MoveFailedError,
  PROFILE_OWN_TABLES,
  PROFILE_SCOPED_TABLES,
  SaveGuestSession,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileRepository,
  WORKSPACE_SCOPED_TABLES,
  profileMigrations,
  type Clock,
  type EncryptedColumn,
  type GuestDataMover,
  type IdGenerator,
  type MoveRequest,
  type Resolution,
} from './index.js';

const FAST = (): KdfParams => ({ algorithm: 'scrypt', salt: 'c2FsdA==', n: 1024, r: 8, p: 1 });
const PASSWORD = 'correct horse battery';
const FORM = { displayName: 'Ann', username: 'ann', password: PASSWORD, staySignedIn: false };
const MIGRATIONS = [
  ...profileMigrations,
  ...requestMigrations,
  ...workspaceMigrations,
  ...networkMigrations,
  ...authMigrations,
  ...settingsMigrations,
];
const NOW = new Date('2026-11-29T09:00:00Z');
const AT = '2026-11-29T09:00:00.000Z';
const clock: Clock = { now: () => NOW };

type Db = Awaited<ReturnType<typeof createTestDatabase>>;

const sequence = (prefix: string): IdGenerator => {
  let n = 0;
  return { next: () => `${prefix}${String((n += 1))}` };
};

interface Rig {
  readonly db: Db;
  readonly keys: MemoryKeyStore;
  readonly session: SessionService;
  readonly repository: SqliteProfileRepository;
  readonly mover: SqliteGuestDataMover;
}

async function rig(options: { encrypted?: readonly EncryptedColumn[] } = {}, extraSql = ''): Promise<Rig> {
  const db = await createTestDatabase(MIGRATIONS);
  if (extraSql !== '') db.connection.exec(extraSql);
  const keys = new MemoryKeyStore();
  const repository = new SqliteProfileRepository(db.connection);
  const mover = new SqliteGuestDataMover(db.connection, { ids: sequence('n'), now: () => NOW, ...options });
  const session = new SessionService(
    {
      profiles: repository,
      mover,
      keys,
      hasher: new CryptoPasswordHasher(FAST),
      wrapper: new CryptoKeyWrapper(FAST),
      keychain: new FakeKeychain(),
      clock,
      ids: sequence('p'),
    },
    new Date('2026-11-29T08:00:00Z'),
  );
  return { db, keys, session, repository, mover };
}

const count = (db: Db, sql: string): number => (db.connection.prepare(sql).get() as { n: number }).n;
const names = (db: Db, sql: string): string[] =>
  (db.connection.prepare(sql).all() as { name: string }[]).map((r) => r.name);

/** Gives the guest session a workspace "Work" with a collection, a folder, a request, a document, an element and presets. */
function seedGuest(db: Db, guestId: string, workspace = 'Work'): void {
  const c = db.connection;
  c.prepare(
    `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at)
     VALUES (?, ?, ?, '', 'blank', 0, '[]', ?, ?)`,
  ).run(`ws-${workspace}`, guestId, workspace, AT, AT);
  const node = (id: string, parent: string | null, kind: string, name: string, position: number): void => {
    c.prepare(
      `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, created_at, modified_at)
       VALUES (?, ?, ?, ?, ?, ?, '', '[]', '', ?, ?)`,
    ).run(id, `ws-${workspace}`, parent, kind, name, position, AT, AT);
  };
  node(`g-api-${workspace}`, null, 'collection', 'API', 0);
  node(`g-sub-${workspace}`, `g-api-${workspace}`, 'folder', 'Users', 0);
  node(`g-req-${workspace}`, `g-sub-${workspace}`, 'request', 'List', 0);
  c.prepare(
    "INSERT INTO workspace_document (id, workspace_id, title, body, pinned, created_at) VALUES (?, ?, 'Notes', 'body', 0, ?)",
  ).run(`g-doc-${workspace}`, `ws-${workspace}`, AT);
  c.prepare(
    "INSERT INTO workspace_element (id, workspace_id, kind, name, created_at) VALUES (?, ?, 'environment', 'Dev', ?)",
  ).run(`g-el-${workspace}`, `ws-${workspace}`, AT);
  c.prepare("INSERT INTO workspace_activity (workspace_id, text, at) VALUES (?, 'created', ?)").run(
    `ws-${workspace}`,
    AT,
  );
}

function seedPreset(db: Db, id: string, profileId: string, name: string): void {
  db.connection
    .prepare("INSERT INTO header_preset (id, profile_id, name, headers, created_at) VALUES (?, ?, ?, '[]', ?)")
    .run(id, profileId, name, AT);
}

/** A permanent profile "ann" with a workspace "Home" that holds a collection "API", signed out again. */
async function withProfile(r: Rig): Promise<string> {
  const created = await r.session.createProfile(FORM);
  if (!created.ok) throw new Error('The profile was not created.');
  const profileId = created.snapshot.profile?.id ?? '';
  const c = r.db.connection;
  c.prepare(
    `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at)
     VALUES ('ws-home', ?, 'Home', '', 'blank', 0, '[]', ?, ?)`,
  ).run(profileId, AT, AT);
  c.prepare(
    `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, created_at, modified_at)
     VALUES ('p-api', 'ws-home', NULL, 'collection', 'API', 0, '', '[]', '', ?, ?)`,
  ).run(AT, AT);
  c.prepare(
    "INSERT INTO workspace_document (id, workspace_id, title, body, pinned, created_at) VALUES ('p-doc', 'ws-home', 'notes', 'old', 0, ?)",
  ).run(AT);
  c.prepare(
    "INSERT INTO workspace_element (id, workspace_id, kind, name, created_at) VALUES ('p-el', 'ws-home', 'environment', 'dev', ?)",
  ).run(AT);
  seedPreset(r.db, 'p-preset', profileId, 'json');
  r.session.signOut();
  return profileId;
}

const columnsOf = (db: Db, column: string): string[] =>
  (
    db.connection
      .prepare(
        `SELECT m.name AS name FROM sqlite_master m JOIN pragma_table_info(m.name) c ON c.name = ?
         WHERE m.type = 'table' AND m.name NOT LIKE 'sqlite_%' ORDER BY m.name`,
      )
      .all(column) as { name: string }[]
  ).map((row) => row.name);

describe('schema contract', () => {
  it('Given the migrated schema, when the tables with a profile_id or workspace_id column are listed, then each one is known to the move', async () => {
    const { db } = await rig();
    expect(columnsOf(db, 'profile_id')).toEqual([...PROFILE_OWN_TABLES, ...PROFILE_SCOPED_TABLES].sort());
    expect(columnsOf(db, 'workspace_id')).toEqual([...WORKSPACE_SCOPED_TABLES].sort());
    db.dispose();
  });
});

describe('saving a guest session into a new profile', () => {
  it('Given a guest session with content, when the guest creates a profile, then everything is in the new profile in one step and the guest is gone', async () => {
    const r = await rig();
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    seedPreset(r.db, 'g-preset', guest, 'JSON');
    r.db.connection
      .prepare("INSERT INTO custom_method (profile_id, name, created_at) VALUES (?, 'PURGE', ?)")
      .run(guest, AT);
    const outcome = await r.session.saveIntoNewProfile(FORM);
    expect(outcome).toMatchObject({ ok: true, snapshot: { state: 'signedIn', profile: { username: 'ann' } } });
    const profile = r.session.snapshot().profile?.id ?? '';
    expect(names(r.db, `SELECT name FROM workspace WHERE profile_id = '${profile}'`)).toEqual(['Work']);
    expect(count(r.db, "SELECT count(*) AS n FROM collection_node WHERE workspace_id = 'ws-Work'")).toBe(3);
    expect(count(r.db, `SELECT count(*) AS n FROM header_preset WHERE profile_id = '${profile}'`)).toBe(1);
    expect(count(r.db, `SELECT count(*) AS n FROM custom_method WHERE profile_id = '${profile}'`)).toBe(1);
    expect(count(r.db, `SELECT count(*) AS n FROM profile WHERE id = '${guest}'`)).toBe(0);
    expect(r.keys.has(guest)).toBe(false);
    expect(r.keys.has(profile)).toBe(true);
    r.db.dispose();
  });

  it('Given a guest session with request history and history settings, when it is saved, then the history belongs to the new profile', async () => {
    const r = await rig();
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    r.db.connection
      .prepare(
        `INSERT INTO history_entry (id, profile_id, workspace_id, sent_at, protocol, method, url, outcome, request_json)
         VALUES ('h1', ?, 'ws-Work', ?, 'http', 'GET', 'https://api.test', 'completed', '{}')`,
      )
      .run(guest, AT);
    r.db.connection
      .prepare(
        'INSERT INTO history_setting (profile_id, save_responses, max_entries, max_age_days) VALUES (?, 0, 5, 6)',
      )
      .run(guest);
    await r.session.saveIntoNewProfile(FORM);
    const profile = r.session.snapshot().profile?.id ?? '';
    expect(
      r.db.connection.prepare('SELECT profile_id AS owner, workspace_id AS workspace FROM history_entry').all(),
    ).toEqual([{ owner: profile, workspace: 'ws-Work' }]);
    expect(count(r.db, `SELECT count(*) AS n FROM history_setting WHERE profile_id = '${profile}'`)).toBe(1);
    r.db.dispose();
  });

  it('Given application settings changed in the guest session, when it is saved into a new profile, then the settings move with it (GR-09)', async () => {
    const r = await rig();
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    r.db.connection
      .prepare("INSERT INTO app_setting (profile_id, key, value) VALUES (?, 'editor.fontSize', '18')")
      .run(guest);
    await r.session.saveIntoNewProfile(FORM);
    const profile = r.session.snapshot().profile?.id ?? '';
    expect(r.db.connection.prepare('SELECT profile_id AS owner, key, value FROM app_setting').all()).toEqual([
      { owner: profile, key: 'editor.fontSize', value: '18' },
    ]);
    r.db.dispose();
  });

  it('Given cookies and allowed domains collected in the guest session, when it is saved into a new profile, then they belong to the new profile', async () => {
    const r = await rig();
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    r.db.connection
      .prepare(
        `INSERT INTO cookie (profile_id, scope, domain, path, name, value, host_only, expires, http_only, secure, same_site)
         VALUES (?, '', 'a.test', '/', 'sid', 'abc', 1, 'Session', 0, 0, '')`,
      )
      .run(guest);
    r.db.connection.prepare("INSERT INTO cookie_allowed_domain (profile_id, domain) VALUES (?, 'a.test')").run(guest);
    await r.session.saveIntoNewProfile(FORM);
    const profile = r.session.snapshot().profile?.id ?? '';
    expect(r.db.connection.prepare('SELECT profile_id AS owner, name FROM cookie').all()).toEqual([
      { owner: profile, name: 'sid' },
    ]);
    expect(r.db.connection.prepare('SELECT profile_id AS owner, domain FROM cookie_allowed_domain').all()).toEqual([
      { owner: profile, domain: 'a.test' },
    ]);
    r.db.dispose();
  });

  it('Given a refused form, when the guest creates a profile, then the form errors are returned and the guest session is kept', async () => {
    const r = await rig();
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    const outcome = await r.session.saveIntoNewProfile({ ...FORM, password: 'short' });
    expect(outcome.ok).toBe(false);
    expect(outcome).toHaveProperty('errors');
    expect(r.session.snapshot().state).toBe('guest');
    expect(count(r.db, "SELECT count(*) AS n FROM workspace WHERE profile_id = '" + guest + "'")).toBe(1);
    r.db.dispose();
  });

  it('Given the move fails midway, when the guest creates a profile, then nothing is written, the profile is not created and the guest session is kept', async () => {
    const encrypted: EncryptedColumn = {
      table: 'secret_note',
      column: 'value',
      guestRowsSql: 'SELECT id FROM secret_note WHERE profile_id = ?',
    };
    const r = await rig(
      { encrypted: [encrypted] },
      'CREATE TABLE secret_note (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, value TEXT NOT NULL);',
    );
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    r.db.connection
      .prepare("INSERT INTO secret_note (id, profile_id, value) VALUES ('s1', ?, 'not encrypted at all')")
      .run(guest);
    const outcome = await r.session.saveIntoNewProfile(FORM);
    expect(outcome).toMatchObject({ ok: false, moveFailed: expect.stringContaining('could not be saved') as string });
    expect(r.session.snapshot().state).toBe('guest');
    expect(count(r.db, 'SELECT count(*) AS n FROM profile WHERE is_temporary = 0')).toBe(0);
    expect(count(r.db, `SELECT count(*) AS n FROM workspace WHERE profile_id = '${guest}'`)).toBe(1);
    expect(r.keys.has(guest)).toBe(true);
    r.db.dispose();
  });

  it('Given authorization stored with the guest key, when the guest creates a profile, then it is encrypted with the key of the profile and reads back', async () => {
    const r = await rig({ encrypted: [AUTH_ENCRYPTED_COLUMN] });
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    const keyOf = (workspaceId: string): Uint8Array => {
      const row = r.db.connection.prepare('SELECT profile_id AS id FROM workspace WHERE id = ?').get(workspaceId) as {
        id: string;
      };
      return r.keys.get(row.id) as Uint8Array;
    };
    const store = new SqliteAuthStore(r.db.connection, keyOf);
    store.save('g-api-Work', 'ws-Work', { type: 'bearer', fields: { token: 'tok-guest' } });
    const before = r.db.connection.prepare("SELECT fields FROM auth_config WHERE id = 'g-api-Work'").get();
    expect((await r.session.saveIntoNewProfile(FORM)).ok).toBe(true);
    expect(store.find('g-api-Work')).toEqual({ type: 'bearer', fields: { token: 'tok-guest' } });
    expect(r.db.connection.prepare("SELECT fields FROM auth_config WHERE id = 'g-api-Work'").get()).not.toEqual(before);
    r.db.dispose();
  });

  it('Given a client certificate with a passphrase made in the guest session, when the guest creates a profile, then it belongs to the profile and the passphrase reads back with its key', async () => {
    const r = await rig({ encrypted: [CERTIFICATE_ENCRYPTED_COLUMN] });
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    const store = new SqliteCertificateRepository(r.db.connection, (profileId) => r.keys.get(profileId) as Uint8Array);
    store.insert(guest, {
      certificate: { id: 'c1', host: 'a.test', crtPath: '/c', keyPath: '/k', hasPassphrase: true },
      passphrase: 'hunter2',
    });
    const before = r.db.connection.prepare("SELECT passphrase FROM client_certificate WHERE id = 'c1'").get();
    expect((await r.session.saveIntoNewProfile(FORM)).ok).toBe(true);
    const profile = r.session.snapshot().profile?.id ?? '';
    expect(store.list(profile)).toEqual([
      {
        certificate: { id: 'c1', host: 'a.test', crtPath: '/c', keyPath: '/k', hasPassphrase: true },
        passphrase: 'hunter2',
      },
    ]);
    expect(r.db.connection.prepare("SELECT passphrase FROM client_certificate WHERE id = 'c1'").get()).not.toEqual(
      before,
    );
    r.db.dispose();
  });

  it('Given a proxy password stored in the guest session, when the guest creates a profile, then it belongs to the profile and reads back with its key', async () => {
    const r = await rig({ encrypted: [PROXY_ENCRYPTED_COLUMN] });
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    const store = new SqliteProxyCredentialRepository(
      r.db.connection,
      (profileId) => r.keys.get(profileId) as Uint8Array,
      { next: () => 'proxy-row' },
    );
    store.set(guest, 'hunter2');
    const before = r.db.connection.prepare("SELECT password FROM proxy_credential WHERE id = 'proxy-row'").get();
    expect((await r.session.saveIntoNewProfile(FORM)).ok).toBe(true);
    const profile = r.session.snapshot().profile?.id ?? '';
    expect(store.get(profile)).toBe('hunter2');
    expect(r.db.connection.prepare("SELECT password FROM proxy_credential WHERE id = 'proxy-row'").get()).not.toEqual(
      before,
    );
    r.db.dispose();
  });

  it('Given a session that is not a guest, when it is saved into a new profile, then the transition is rejected', async () => {
    const r = await rig();
    await expect(r.session.saveIntoNewProfile(FORM)).rejects.toThrow(InvalidTransitionError);
    r.db.dispose();
  });
});

describe('saving a guest session into an existing profile', () => {
  async function guestAndProfile(): Promise<{ r: Rig; guest: string; profile: string }> {
    const r = await rig();
    const profile = await withProfile(r);
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    seedPreset(r.db, 'g-preset', guest, 'JSON');
    return { r, guest, profile };
  }

  it('Given a guest session, when the right password is typed, then the counts per kind, the workspaces of the profile and the proposed name are shown', async () => {
    const { r } = await guestAndProfile();
    const prepared = r.session.prepareSave(r.session.listProfiles()[0]?.id ?? '', PASSWORD);
    expect(prepared).toMatchObject({
      ok: true,
      overview: {
        summary: {
          workspaces: 1,
          collections: 1,
          folders: 1,
          requests: 1,
          documents: 1,
          elements: 1,
          headerPresets: 1,
        },
        workspaces: [{ id: 'ws-home', name: 'Home' }],
        newWorkspaceName: 'Guest session 2026-11-29',
      },
    });
    r.db.dispose();
  });

  it('Given a wrong password, when the guest tries to save, then the refusal is returned and the session stays a guest', async () => {
    const { r, profile } = await guestAndProfile();
    expect(r.session.prepareSave(profile, 'wrong password here')).toMatchObject({
      ok: false,
      reason: 'wrong-password',
    });
    expect(r.keys.has(profile)).toBe(false);
    expect(r.session.snapshot().state).toBe('guest');
    r.db.dispose();
  });

  it('Given an existing workspace as the target, when the conflicts are asked, then same names at the root are listed and merging resolves each as chosen', async () => {
    const { r, guest, profile } = await guestAndProfile();
    r.session.prepareSave(profile, PASSWORD);
    const found = r.session.saveConflicts({ kind: 'existing', workspaceId: 'ws-home' });
    expect(found.map((c) => `${c.kind}:${c.name}`)).toEqual([
      'collection:API',
      'element:Dev',
      'document:Notes',
      'header preset:JSON',
    ]);
    const resolutions: Record<string, Resolution> = {
      'collection_node:g-api-Work': 'keep-both',
      'workspace_document:g-doc-Work': 'replace',
      'header_preset:g-preset': 'skip',
    };
    const saved = await r.session.saveIntoProfile({
      target: { kind: 'existing', workspaceId: 'ws-home' },
      resolutions,
      fallback: 'skip',
    });
    expect(saved).toMatchObject({ ok: true, snapshot: { state: 'signedIn' } });
    expect(
      names(
        r.db,
        "SELECT name FROM collection_node WHERE workspace_id = 'ws-home' AND parent_id IS NULL ORDER BY position",
      ),
    ).toEqual(['API', 'API (guest)']);
    expect(count(r.db, "SELECT count(*) AS n FROM collection_node WHERE workspace_id = 'ws-home'")).toBe(4);
    expect(names(r.db, "SELECT title AS name FROM workspace_document WHERE workspace_id = 'ws-home'")).toEqual([
      'Notes',
    ]);
    expect(names(r.db, `SELECT name FROM header_preset WHERE profile_id = '${profile}'`)).toEqual(['json']);
    expect(count(r.db, `SELECT count(*) AS n FROM workspace WHERE profile_id = '${guest}'`)).toBe(0);
    expect(count(r.db, `SELECT count(*) AS n FROM profile WHERE id = '${guest}'`)).toBe(0);
    r.db.dispose();
  });

  it('Given one choice for all, when the fallback is replace, then the profile loses its clashing elements and keeps the guest ones', async () => {
    const { r, profile } = await guestAndProfile();
    r.session.prepareSave(profile, PASSWORD);
    await r.session.saveIntoProfile({
      target: { kind: 'existing', workspaceId: 'ws-home' },
      resolutions: {},
      fallback: 'replace',
    });
    expect(count(r.db, "SELECT count(*) AS n FROM collection_node WHERE id = 'p-api'")).toBe(0);
    expect(count(r.db, "SELECT count(*) AS n FROM workspace_document WHERE id = 'p-doc'")).toBe(0);
    expect(names(r.db, `SELECT name FROM header_preset WHERE profile_id = '${profile}'`)).toEqual(['JSON']);
    r.db.dispose();
  });

  it('Given a new workspace as the target, when the session is saved, then it is named after the session date and holds everything', async () => {
    const { r, profile } = await guestAndProfile();
    r.session.prepareSave(profile, PASSWORD);
    expect(r.session.saveConflicts({ kind: 'new', name: 'Guest session 2026-11-29' }).map((c) => c.kind)).toEqual([
      'header preset',
    ]);
    await r.session.saveIntoProfile({
      target: { kind: 'new', name: 'Guest session 2026-11-29' },
      resolutions: {},
      fallback: 'keep-both',
    });
    expect(names(r.db, `SELECT name FROM workspace WHERE profile_id = '${profile}' ORDER BY name`)).toEqual([
      'Guest session 2026-11-29',
      'Home',
    ]);
    expect(count(r.db, "SELECT count(*) AS n FROM collection_node WHERE workspace_id = 'n1'")).toBe(3);
    expect(names(r.db, `SELECT name FROM header_preset WHERE profile_id = '${profile}' ORDER BY name`)).toEqual([
      'JSON (guest)',
      'json',
    ]);
    r.db.dispose();
  });

  it('Given a name that is already taken, when a new workspace is created for the session, then a number makes it unique; two guest workspaces merge side by side', async () => {
    const { r, guest, profile } = await guestAndProfile();
    seedGuest(r.db, guest, 'Second');
    r.db.connection.prepare("UPDATE workspace SET name = 'Taken' WHERE id = 'ws-home'").run();
    r.session.prepareSave(profile, PASSWORD);
    await r.session.saveIntoProfile({ target: { kind: 'new', name: 'Taken' }, resolutions: {}, fallback: 'skip' });
    expect(names(r.db, `SELECT name FROM workspace WHERE profile_id = '${profile}' ORDER BY name`)).toEqual([
      'Taken',
      'Taken (2)',
    ]);
    expect(
      names(r.db, "SELECT name FROM collection_node WHERE workspace_id = 'n1' AND parent_id IS NULL ORDER BY position"),
    ).toEqual(['API', 'API']);
    r.db.dispose();
  });

  it('Given the profile prepared but the move failing, when the guest saves, then the failure is returned, nothing is written and the guest session is kept', async () => {
    const { r, guest, profile } = await guestAndProfile();
    r.session.prepareSave(profile, PASSWORD);
    r.db.connection.exec('DROP TABLE workspace_activity');
    const outcome = await r.session.saveIntoProfile({
      target: { kind: 'new', name: 'Y' },
      resolutions: {},
      fallback: 'skip',
    });
    expect(outcome).toMatchObject({ ok: false, moveFailed: expect.stringContaining('could not be saved') as string });
    expect(r.session.snapshot().state).toBe('guest');
    expect(count(r.db, `SELECT count(*) AS n FROM workspace WHERE profile_id = '${guest}'`)).toBe(1);
    expect(count(r.db, `SELECT count(*) AS n FROM workspace WHERE profile_id = '${profile}'`)).toBe(1);
    r.db.dispose();
  });

  it('Given a cancelled save, when the key of the profile is looked up, then it is gone; saving without preparing is rejected', async () => {
    const { r, profile } = await guestAndProfile();
    r.session.prepareSave(profile, PASSWORD);
    expect(r.keys.has(profile)).toBe(true);
    r.session.cancelSave();
    expect(r.keys.has(profile)).toBe(false);
    r.session.cancelSave();
    expect(() => r.session.saveConflicts({ kind: 'own' })).toThrow(InvalidTransitionError);
    await expect(
      r.session.saveIntoProfile({ target: { kind: 'own' }, resolutions: {}, fallback: 'skip' }),
    ).rejects.toThrow(InvalidTransitionError);
    r.db.dispose();
  });

  it('Given a second profile typed after the first, when preparing again, then the first key is dropped', async () => {
    const { r, profile } = await guestAndProfile();
    r.session.prepareSave(profile, PASSWORD);
    r.session.prepareSave(profile, PASSWORD);
    expect(r.keys.has(profile)).toBe(true);
    r.db.dispose();
  });

  it('Given a session that is not a guest, when a save is prepared, then the transition is rejected', async () => {
    const r = await rig();
    expect(() => r.session.prepareSave('x', PASSWORD)).toThrow(InvalidTransitionError);
    r.db.dispose();
  });
});

describe('own target conflicts', () => {
  it('Given a guest workspace named like one of the profile, when the conflicts are asked for the own target, then the workspace is listed and keep both renames it', async () => {
    const r = await rig();
    const profile = await withProfile(r);
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest, 'Home');
    expect(r.mover.conflicts(guest, profile, { kind: 'own' }).map((c) => c.kind)).toEqual(['workspace']);
    r.mover.transaction(() => {
      r.mover.move(request(guest, profile, { 'workspace:ws-Home': 'keep-both' }, 'skip'));
    });
    expect(names(r.db, `SELECT name FROM workspace WHERE profile_id = '${profile}' ORDER BY name`)).toEqual([
      'Home',
      'Home (guest)',
    ]);
    r.db.dispose();
  });

  it('Given the same clash, when it is skipped or replaced, then the guest workspace is dropped or the profile one is', async () => {
    const skip = await rig();
    const skipProfile = await withProfile(skip);
    const skipGuest = skip.session.startGuest().profile?.id ?? '';
    seedGuest(skip.db, skipGuest, 'Home');
    skip.mover.transaction(() => {
      skip.mover.move(request(skipGuest, skipProfile, {}, 'skip'));
    });
    expect(count(skip.db, "SELECT count(*) AS n FROM workspace WHERE id = 'ws-Home'")).toBe(0);
    expect(count(skip.db, "SELECT count(*) AS n FROM workspace WHERE id = 'ws-home'")).toBe(1);
    skip.db.dispose();
    const replace = await rig();
    const replaceProfile = await withProfile(replace);
    const replaceGuest = replace.session.startGuest().profile?.id ?? '';
    seedGuest(replace.db, replaceGuest, 'Home');
    replace.mover.transaction(() => {
      replace.mover.move(request(replaceGuest, replaceProfile, {}, 'replace'));
    });
    expect(count(replace.db, "SELECT count(*) AS n FROM workspace WHERE id = 'ws-home'")).toBe(0);
    expect(count(replace.db, "SELECT count(*) AS n FROM workspace WHERE id = 'ws-Home'")).toBe(1);
    replace.db.dispose();
  });

  it('Given a name taken twice, when keep both renames, then the counter grows until the name is free', async () => {
    const r = await rig();
    const profile = await withProfile(r);
    r.db.connection
      .prepare(
        `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at)
         VALUES ('ws-x', ?, 'Home (guest)', '', 'blank', 0, '[]', ?, ?)`,
      )
      .run(profile, AT, AT);
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest, 'Home');
    r.mover.transaction(() => {
      r.mover.move(request(guest, profile, {}, 'keep-both'));
    });
    expect(names(r.db, `SELECT name FROM workspace WHERE profile_id = '${profile}' ORDER BY name`)).toEqual([
      'Home',
      'Home (guest 2)',
      'Home (guest)',
    ]);
    r.db.dispose();
  });
});

function request(
  guestId: string,
  profileId: string,
  resolutions: Record<string, Resolution>,
  fallback: Resolution,
): MoveRequest {
  return {
    guestId,
    profileId,
    target: { kind: 'own' },
    resolutions,
    fallback,
    keys: { from: generateDataKey(), to: generateDataKey() },
  };
}

describe('default clock', () => {
  it('Given a mover built without a clock, when the session is saved into a new workspace, then the real time is used', async () => {
    const r = await rig();
    const profile = await withProfile(r);
    const guest = r.session.startGuest().profile?.id ?? '';
    seedGuest(r.db, guest);
    const mover = new SqliteGuestDataMover(r.db.connection, { ids: sequence('d') });
    mover.transaction(() => {
      mover.move({ ...request(guest, profile, {}, 'skip'), target: { kind: 'new', name: 'Today' } });
    });
    expect(names(r.db, "SELECT name FROM workspace WHERE id = 'd1'")).toEqual(['Today']);
    r.db.dispose();
  });
});

describe('re-encryption', () => {
  const column: EncryptedColumn = {
    table: 'secret_note',
    column: 'value',
    guestRowsSql: 'SELECT id FROM secret_note WHERE profile_id = ?',
  };
  const sql = 'CREATE TABLE secret_note (id TEXT PRIMARY KEY, profile_id TEXT NOT NULL, value TEXT NOT NULL);';

  it('Given guest secrets, when the session is saved, then they are encrypted with the profile key and no longer open with the guest key', async () => {
    const r = await rig({ encrypted: [column] }, sql);
    const guest = r.session.startGuest().profile?.id ?? '';
    const guestKey = r.keys.get(guest) ?? Buffer.alloc(0);
    r.db.connection
      .prepare('INSERT INTO secret_note (id, profile_id, value) VALUES (?, ?, ?)')
      .run('s1', guest, encryptField(guestKey, 'my secret', { table: 'secret_note', column: 'value', rowId: 's1' }));
    const outcome = await r.session.saveIntoNewProfile(FORM);
    expect(outcome.ok).toBe(true);
    const profileKey = r.keys.get(r.session.snapshot().profile?.id ?? '') ?? Buffer.alloc(0);
    const stored = (r.db.connection.prepare("SELECT value FROM secret_note WHERE id = 's1'").get() as { value: string })
      .value;
    expect(decryptField(profileKey, stored, { table: 'secret_note', column: 'value', rowId: 's1' })).toBe('my secret');
    expect(() => decryptField(guestKey, stored, { table: 'secret_note', column: 'value', rowId: 's1' })).toThrow();
    r.db.dispose();
  });
});

/** A mover that does nothing; `transaction` runs the work, or fails with the given error. */
function fakeMover(failure?: Error): GuestDataMover {
  return {
    summarize: () => ({
      workspaces: 0,
      collections: 0,
      folders: 0,
      requests: 0,
      documents: 0,
      elements: 0,
      headerPresets: 0,
    }),
    workspacesOf: () => [],
    conflicts: () => [],
    transaction: (work) => {
      if (failure !== undefined) throw failure;
      return work();
    },
    move: () => undefined,
  };
}

const saverOf = (mover: GuestDataMover, keys = new MemoryKeyStore()): SaveGuestSession =>
  new SaveGuestSession({ mover, profiles: { scrub: () => undefined }, keys, clock });

const CHOICES = { target: { kind: 'own' }, resolutions: {}, fallback: 'skip' } as const;

describe('SaveGuestSession', () => {
  it('Given a mover that fails, when saving, then the failure is reported as a MoveFailedError that carries the cause', () => {
    const keys = new MemoryKeyStore();
    keys.generate('guest');
    keys.generate('profile');
    expect(() => {
      saverOf(fakeMover(new Error('disk full')), keys).intoExistingProfile('guest', 'profile', CHOICES);
    }).toThrow('The guest session could not be saved: disk full');
    expect(new MoveFailedError('disk full').message).toBe('The guest session could not be saved: disk full');
  });

  it('Given the keys are missing, when saving into an existing profile, then it fails as a move failure and writes nothing', () => {
    expect(() => {
      saverOf(fakeMover()).intoExistingProfile('guest', 'profile', CHOICES);
    }).toThrow(MoveFailedError);
  });

  it('Given the guest key is missing, when saving into a new profile, then it fails as a move failure', () => {
    const created = {
      ok: true as const,
      profile: {
        id: 'x',
        name: 'x',
        isTemporary: false,
        createdAt: AT,
        username: 'x',
        avatar: undefined,
        isDefault: false,
      },
      recoveryKey: 'k',
      dataKey: Buffer.alloc(32),
    };
    expect(() => saverOf(fakeMover()).intoNewProfile('guest', () => created)).toThrow(MoveFailedError);
  });
});
