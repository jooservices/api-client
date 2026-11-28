import { profileMigrations } from '@api-client/profiles';
import { migrate, openConnection, platformMigrations } from '@api-client/storage';
import { createTestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import { childrenOf, SqliteNodeRepository, workspaceMigrations } from './index.js';

const COLLECTIONS = 200;
const REQUESTS_PER_COLLECTION = 50;

describe('performance with a seeded database', () => {
  it('Given 10,000 requests in 200 collections, when the app starts and the tree is read, then it is ready in under 3 seconds', async () => {
    const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
    db.connection
      .prepare(
        "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p', 'p', 0, '2026-01-01T00:00:00.000Z')",
      )
      .run();
    db.connection
      .prepare(
        "INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at) VALUES ('w', 'p', 'W', '', 'blank', 0, '[]', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
      )
      .run();
    const insert = db.connection.prepare(
      `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, method, protocol, created_at, modified_at)
       VALUES (?, 'w', ?, ?, ?, ?, '', '[]', 'draft', ?, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
    );
    db.connection.transaction(() => {
      for (let c = 0; c < COLLECTIONS; c += 1) {
        insert.run(`c${String(c)}`, null, 'collection', `Collection ${String(c)}`, c, null, null);
        for (let r = 0; r < REQUESTS_PER_COLLECTION; r += 1) {
          insert.run(
            `r${String(c)}-${String(r)}`,
            `c${String(c)}`,
            'request',
            `Request ${String(r)}`,
            r,
            'GET',
            'http',
          );
        }
      }
    })();
    db.connection.close();

    const started = performance.now();
    await migrate(db.path, [...platformMigrations, ...profileMigrations, ...workspaceMigrations]);
    const connection = openConnection(db.path);
    const nodes = new SqliteNodeRepository(connection).list('w');
    const elapsed = performance.now() - started;

    expect(nodes).toHaveLength(COLLECTIONS * (REQUESTS_PER_COLLECTION + 1));
    expect(childrenOf(nodes, 'c0')).toHaveLength(REQUESTS_PER_COLLECTION);
    expect(elapsed).toBeLessThan(3000);
    connection.close();
  });
});
