import { authMigrations } from '@api-client/auth/adapters';
import { networkMigrations } from '@api-client/network/adapters';
import { settingsMigrations } from '@api-client/settings/adapters';
import { requestMigrations } from '@api-client/requests/adapters';
import { FakeKeychain, createTestDatabase } from '@api-client/testing';
import { workspaceMigrations } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import {
  CryptoKeyWrapper,
  CryptoPasswordHasher,
  MemoryKeyStore,
  SessionService,
  SqliteGuestDataMover,
  SqliteProfileRepository,
  UnsavedItemsQuery,
  profileMigrations,
  unsavedItemCount,
  type ContentSummary,
  type IdGenerator,
} from './index.js';

const NOW = new Date('2026-11-29T09:00:00Z');
const AT = '2026-11-29T09:00:00.000Z';
const FAST = (): { algorithm: 'scrypt'; salt: string; n: number; r: number; p: number } => ({
  algorithm: 'scrypt',
  salt: 'c2FsdA==',
  n: 1024,
  r: 8,
  p: 1,
});
const MIGRATIONS = [
  ...profileMigrations,
  ...requestMigrations,
  ...workspaceMigrations,
  ...networkMigrations,
  ...authMigrations,
  ...settingsMigrations,
];

const sequence = (prefix: string): IdGenerator => {
  let n = 0;
  return { next: () => `${prefix}${String((n += 1))}` };
};

async function rig(): Promise<{
  session: SessionService;
  db: Awaited<ReturnType<typeof createTestDatabase>>;
}> {
  const db = await createTestDatabase(MIGRATIONS);
  const session = new SessionService(
    {
      profiles: new SqliteProfileRepository(db.connection),
      mover: new SqliteGuestDataMover(db.connection, { ids: sequence('n'), now: () => NOW }),
      keys: new MemoryKeyStore(),
      hasher: new CryptoPasswordHasher(FAST),
      wrapper: new CryptoKeyWrapper(FAST),
      keychain: new FakeKeychain(),
      clock: { now: () => NOW },
      ids: sequence('p'),
    },
    new Date('2026-11-29T08:00:00Z'),
  );
  return { session, db };
}

const summary = (over: Partial<ContentSummary>): ContentSummary => ({
  workspaces: 0,
  collections: 0,
  folders: 0,
  requests: 0,
  documents: 0,
  elements: 0,
  headerPresets: 0,
  ...over,
});

describe('unsaved items of a guest session', () => {
  it('Given a summary, when the items are counted, then collections, folders, requests, elements and presets count while workspaces and documents do not', () => {
    expect(unsavedItemCount(summary({ workspaces: 3 }))).toBe(0);
    expect(
      unsavedItemCount(
        summary({
          workspaces: 1,
          collections: 1,
          folders: 2,
          requests: 3,
          documents: 4,
          elements: 5,
          headerPresets: 6,
        }),
      ),
    ).toBe(17);
  });

  it('Given a mover, when the query counts, then it asks the mover for the summary of that guest', () => {
    const asked: string[] = [];
    const query = new UnsavedItemsQuery({
      summarize: (guestId) => {
        asked.push(guestId);
        return summary({ requests: 2 });
      },
    });
    expect(query.count('g1')).toBe(2);
    expect(asked).toEqual(['g1']);
  });

  it('Given a guest session, when work is added, then the number follows it and it is 0 outside a guest session', async () => {
    const { session, db } = await rig();
    expect(session.unsavedItems()).toBe(0);
    const guest = session.startGuest().profile?.id ?? '';
    expect(session.unsavedItems()).toBe(0);
    db.connection
      .prepare(
        `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at)
         VALUES ('ws', ?, 'Work', '', 'blank', 0, '[]', ?, ?)`,
      )
      .run(guest, AT, AT);
    const node = (id: string, kind: string): void => {
      db.connection
        .prepare(
          `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, created_at, modified_at)
           VALUES (?, 'ws', NULL, ?, ?, 0, '', '[]', '', ?, ?)`,
        )
        .run(id, kind, id, AT, AT);
    };
    node('c1', 'collection');
    expect(session.unsavedItems()).toBe(1);
    node('r1', 'request');
    expect(session.unsavedItems()).toBe(2);
    session.discard();
    expect(session.unsavedItems()).toBe(0);
    db.dispose();
  });
});
