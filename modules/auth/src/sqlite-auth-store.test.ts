import { generateDataKey } from '@api-client/crypto';
import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase } from '@api-client/testing';
import { workspaceMigrations } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { AUTH_ENCRYPTED_COLUMN, SqliteAuthStore, authMigrations } from './adapters/index.js';

const AT = '2026-01-01T00:00:00.000Z';

async function setup(): Promise<{
  readonly db: Awaited<ReturnType<typeof createTestDatabase>>;
  readonly key: Uint8Array;
  readonly store: SqliteAuthStore;
}> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations, ...authMigrations]);
  db.connection
    .prepare("INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'x', 0, ?)")
    .run(AT);
  db.connection
    .prepare("INSERT INTO workspace VALUES ('w1', 'p1', 'W', '', 'blank', 0, '[]', NULL, NULL, ?, ?)")
    .run(AT, AT);
  const key = generateDataKey();
  return { db, key, store: new SqliteAuthStore(db.connection, () => key) };
}

describe('stored authorization', () => {
  it('Given a saved configuration, then it is read back, replaced on a second save and removed', async () => {
    const { db, store } = await setup();
    store.save('r1', 'w1', { type: 'bearer', fields: { token: 'one' } });
    expect(store.find('r1')).toEqual({ type: 'bearer', fields: { token: 'one' } });
    store.save('r1', 'w1', { type: 'bearer', fields: { token: 'two' } });
    expect(store.find('r1')?.fields['token']).toBe('two');
    expect(store.find('other')).toBeUndefined();
    store.remove('r1');
    expect(store.find('r1')).toBeUndefined();
    db.dispose();
  });

  it('Given secret fields stored, then they are encrypted with the profile key and the type stays readable', async () => {
    const { db, store } = await setup();
    store.save('r1', 'w1', { type: 'bearer', fields: { token: 'super-secret-value' } });
    const row = db.connection.prepare("SELECT type, fields FROM auth_config WHERE id = 'r1'").get() as {
      type: string;
      fields: string;
    };
    expect(row.type).toBe('bearer');
    expect(row.fields).toMatch(/^v1:/);
    expect(row.fields).not.toContain('super-secret-value');
    expect(() => new SqliteAuthStore(db.connection, () => generateDataKey()).find('r1')).toThrow();
    db.dispose();
  });

  it('Given a row moved to another element, then it cannot be read there because the location is authenticated', async () => {
    const { db, store } = await setup();
    store.save('r1', 'w1', { type: 'bearer', fields: { token: 'x' } });
    db.connection.prepare("UPDATE auth_config SET id = 'r2' WHERE id = 'r1'").run();
    expect(() => store.find('r2')).toThrow();
    db.dispose();
  });

  it('Given the guest rows query, then it selects the rows of the workspaces of the profile only', async () => {
    const { db, store } = await setup();
    db.connection
      .prepare("INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p2', 'y', 0, ?)")
      .run(AT);
    db.connection
      .prepare("INSERT INTO workspace VALUES ('w2', 'p2', 'V', '', 'blank', 0, '[]', NULL, NULL, ?, ?)")
      .run(AT, AT);
    store.save('r1', 'w1', { type: 'bearer', fields: { token: 'x' } });
    store.save('r2', 'w2', { type: 'bearer', fields: { token: 'y' } });
    expect(db.connection.prepare(AUTH_ENCRYPTED_COLUMN.guestRowsSql).all('p1')).toEqual([{ id: 'r1' }]);
    db.dispose();
  });

  it('Given a workspace deleted, then its authorization goes with it', async () => {
    const { db, store } = await setup();
    store.save('r1', 'w1', { type: 'bearer', fields: { token: 'x' } });
    db.connection.prepare("DELETE FROM workspace WHERE id = 'w1'").run();
    expect(store.find('r1')).toBeUndefined();
    db.dispose();
  });
});
