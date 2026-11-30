import { profileMigrations } from '@api-client/profiles';
import type { Connection } from '@api-client/storage';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { workspaceMigrations } from '@api-client/workspaces';
import { describe, expect, it } from 'vitest';
import { SqliteSearchIndex, searchMigrations } from './adapters/index.js';
import {
  DEFAULT_OPTIONS,
  MAX_TERMS,
  SEARCH_LIMIT,
  SearchService,
  fieldsFor,
  matchExpression,
  parseSearchQuery,
  type SearchHit,
  type SearchIndex,
} from './index.js';

describe('query parser', () => {
  it('Given plain words, when parsed, then each is a prefix term and the text is kept', () => {
    expect(parseSearchQuery('  get  users ')).toEqual({
      mode: 'search',
      text: 'get users',
      terms: [
        { text: 'get', phrase: false },
        { text: 'users', phrase: false },
      ],
      kinds: [],
    });
  });

  it('Given a quoted phrase, when parsed, then it is one exact term; an unterminated quote runs to the end', () => {
    expect(parseSearchQuery('"user list" x').terms).toEqual([
      { text: 'user list', phrase: true },
      { text: 'x', phrase: false },
    ]);
    expect(parseSearchQuery('"open end').terms).toEqual([{ text: 'open end', phrase: true }]);
    expect(parseSearchQuery('""  y').terms).toEqual([{ text: 'y', phrase: false }]);
  });

  it('Given type filters, when parsed, then the kinds narrow the search without becoming terms; repeats and unknown kinds are handled', () => {
    const query = parseSearchQuery('type:request kind:Folder type:request type:nothing ping');
    expect(query.kinds).toEqual(['request', 'folder']);
    expect(query.terms.map((term) => term.text)).toEqual(['type:nothing', 'ping']);
  });

  it('Given a quoted filter word, when parsed, then it is searched as text', () => {
    expect(parseSearchQuery('"type:request"').kinds).toEqual([]);
  });

  it('Given a greater-than prefix, when parsed, then it is a command and the rest is the command text', () => {
    expect(parseSearchQuery(' > open sett')).toEqual({ mode: 'command', text: 'open sett', terms: [], kinds: [] });
  });

  it('Given more words than the limit, when parsed, then the extra words are dropped', () => {
    const words = Array.from({ length: MAX_TERMS + 3 }, (_, index) => `w${String(index)}`).join(' ');
    expect(parseSearchQuery(words).terms).toHaveLength(MAX_TERMS);
  });

  it('Given options, when the fields are listed, then names, descriptions and URLs always come first', () => {
    expect(fieldsFor(DEFAULT_OPTIONS)).toEqual(['name', 'description', 'url']);
    expect(fieldsFor({ bodies: true, headers: true, scripts: true })).toEqual([
      'name',
      'description',
      'url',
      'headers',
      'body',
      'scripts',
    ]);
  });

  it('Given terms, when the match expression is built, then words are prefixes, phrases are exact and quotes are doubled', () => {
    expect(
      matchExpression(
        [
          { text: 'ab"c', phrase: false },
          { text: 'x y', phrase: true },
        ],
        ['name', 'url'],
      ),
    ).toBe('{name url} : ("ab""c"* AND "x y")');
    expect(matchExpression([], ['name'])).toBe('');
  });
});

describe('search service', () => {
  const hit = (id: string, kind: SearchHit['kind']): SearchHit => ({
    id,
    kind,
    name: id,
    path: [],
    method: undefined,
    field: 'name',
    snippet: id,
  });

  it('Given hits of several kinds, when searched, then the groups come in the order collection, folder, request and empty ones are left out', () => {
    const index: SearchIndex = { search: () => [hit('r', 'request'), hit('c', 'collection'), hit('r2', 'request')] };
    const answer = new SearchService(index).search('w', 'x');
    expect(answer).toMatchObject({ mode: 'search' });
    expect(answer.mode === 'search' ? answer.groups.map((group) => [group.kind, group.hits.length]) : []).toEqual([
      ['collection', 1],
      ['request', 2],
    ]);
  });

  it('Given a command text, when searched, then the index is not asked', () => {
    const index: SearchIndex = {
      search: () => {
        throw new Error('not expected');
      },
    };
    expect(new SearchService(index).search('w', '>save')).toEqual({ mode: 'command', text: 'save' });
  });

  it('Given only filters or nothing, when searched, then there are no groups and the index is not asked', () => {
    const index: SearchIndex = {
      search: () => {
        throw new Error('not expected');
      },
    };
    expect(new SearchService(index).search('w', 'type:request')).toEqual({ mode: 'search', groups: [] });
  });

  it('Given the limit constant, when read, then it is the number of results asked of the index', () => {
    let asked = 0;
    new SearchService({
      search: (_workspace, _query, _options, limit) => {
        asked = limit;
        return [];
      },
    }).search('w', 'a');
    expect(asked).toBe(SEARCH_LIMIT);
  });
});

const now = '2026-11-30T10:00:00.000Z';

async function database(): Promise<TestDatabase> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations, ...searchMigrations]);
  db.connection.prepare("INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p', 'Ann', 0, ?)").run(now);
  db.connection
    .prepare(
      `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at)
       VALUES ('w', 'p', 'Main', '', 'blank', 0, '[]', ?, ?)`,
    )
    .run(now, now);
  return db;
}

function addNode(
  connection: Connection,
  node: { id: string; kind: string; name: string; parent?: string; description?: string; method?: string },
): void {
  connection
    .prepare(
      `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, method, protocol, created_at, modified_at)
       VALUES (?, 'w', ?, ?, ?, 0, ?, '[]', '', ?, 'http', ?, ?)`,
    )
    .run(node.id, node.parent ?? null, node.kind, node.name, node.description ?? '', node.method ?? null, now, now);
}

function setContent(connection: Connection, id: string, request: Record<string, unknown>): void {
  const content = JSON.stringify({ version: 1, request });
  connection
    .prepare(
      `INSERT INTO request_content (node_id, content, created_by) VALUES (?, ?, 'Ann')
       ON CONFLICT (node_id) DO UPDATE SET content = excluded.content`,
    )
    .run(id, content);
}

const find = (db: TestDatabase, text: string, options = DEFAULT_OPTIONS): SearchHit[] =>
  new SqliteSearchIndex(db.connection).search('w', parseSearchQuery(text), options, 50);

describe('SQLite search index', () => {
  async function seeded(): Promise<TestDatabase> {
    const db = await database();
    addNode(db.connection, { id: 'c1', kind: 'collection', name: 'Billing API', description: 'Invoices and payments' });
    addNode(db.connection, { id: 'f1', kind: 'folder', name: 'Invoices', parent: 'c1' });
    addNode(db.connection, { id: 'r1', kind: 'request', name: 'List invoices', parent: 'f1', method: 'GET' });
    setContent(db.connection, 'r1', {
      url: 'https://api.example.test/v1/invoices?limit=10',
      headers: [{ key: 'X-Tenant', value: 'acme-corp' }],
      body: { mode: 'raw', text: '{"customer":"zebra"}' },
    });
    addNode(db.connection, { id: 'r2', kind: 'request', name: 'Pay', parent: 'c1', method: 'POST' });
    setContent(db.connection, 'r2', {
      url: 'https://pay.example.test/charge',
      headers: [],
      body: { mode: 'urlEncoded', rows: [{ key: 'token', value: 'tok_walrus' }] },
    });
    return db;
  }

  it('Given names, descriptions and URLs, when searched, then elements match by prefix with their path, method and the field that matched', async () => {
    const db = await seeded();
    expect(find(db, 'invo').map((hit) => [hit.id, hit.field])).toEqual(
      expect.arrayContaining([
        ['c1', 'description'],
        ['f1', 'name'],
        ['r1', 'name'],
      ]),
    );
    const request = find(db, 'type:request limit').at(0);
    expect(request).toMatchObject({
      id: 'r1',
      kind: 'request',
      method: 'GET',
      path: ['Billing API', 'Invoices'],
      field: 'url',
    });
    expect(request?.snippet).toContain('limit');
    db.dispose();
  });

  it('Given bodies and headers that hold a word, when searched without and with the options, then they match only when asked', async () => {
    const db = await seeded();
    expect(find(db, 'zebra')).toEqual([]);
    expect(find(db, 'acme')).toEqual([]);
    expect(find(db, 'zebra', { ...DEFAULT_OPTIONS, bodies: true }).map((hit) => hit.id)).toEqual(['r1']);
    expect(find(db, 'acme', { ...DEFAULT_OPTIONS, headers: true })).toMatchObject([{ id: 'r1', field: 'headers' }]);
    expect(find(db, 'walrus', { ...DEFAULT_OPTIONS, bodies: true }).map((hit) => hit.id)).toEqual(['r2']);
    expect(find(db, 'scripty', { ...DEFAULT_OPTIONS, scripts: true })).toEqual([]);
    db.dispose();
  });

  it('Given a name with accents, when searched without them, then it matches and the name is shown as the match', async () => {
    const db = await seeded();
    addNode(db.connection, { id: 'r9', kind: 'request', name: 'Café menu', parent: 'c1', method: 'GET' });
    expect(find(db, 'cafe')).toMatchObject([{ id: 'r9', field: 'name', snippet: 'Café menu' }]);
    db.dispose();
  });

  it('Given a phrase and a kind filter, when searched, then only the exact phrase of that kind matches', async () => {
    const db = await seeded();
    expect(find(db, '"list invoices"').map((hit) => hit.id)).toEqual(['r1']);
    expect(find(db, 'type:folder invo').map((hit) => hit.id)).toEqual(['f1']);
    expect(
      find(db, 'type:collection type:folder invo')
        .map((hit) => hit.kind)
        .sort(),
    ).toEqual(['collection', 'folder']);
    db.dispose();
  });

  it('Given an element that is created, renamed, deleted and restored, when searched, then the index follows every step', async () => {
    const db = await seeded();
    addNode(db.connection, { id: 'r3', kind: 'request', name: 'Refund order', parent: 'c1', method: 'POST' });
    expect(find(db, 'refund').map((hit) => hit.id)).toEqual(['r3']);
    db.connection.prepare("UPDATE collection_node SET name = 'Cancel order' WHERE id = 'r3'").run();
    expect(find(db, 'refund')).toEqual([]);
    expect(find(db, 'cancel').map((hit) => hit.id)).toEqual(['r3']);
    db.connection.prepare("DELETE FROM collection_node WHERE id = 'r3'").run();
    expect(find(db, 'cancel')).toEqual([]);
    addNode(db.connection, { id: 'r3', kind: 'request', name: 'Cancel order', parent: 'c1', method: 'POST' });
    expect(find(db, 'cancel').map((hit) => hit.id)).toEqual(['r3']);
    db.dispose();
  });

  it('Given a saved request whose content changes and is removed, when searched, then the URL and body follow', async () => {
    const db = await seeded();
    setContent(db.connection, 'r2', { url: 'https://pay.example.test/refund', headers: [], body: { mode: 'none' } });
    expect(find(db, 'refund').map((hit) => hit.id)).toEqual(['r2']);
    expect(find(db, 'walrus', { ...DEFAULT_OPTIONS, bodies: true })).toEqual([]);
    db.connection.prepare("DELETE FROM request_content WHERE node_id = 'r2'").run();
    expect(find(db, 'refund')).toEqual([]);
    db.dispose();
  });

  it('Given content that is not a saved request, when stored, then the element is still indexed by name and nothing fails', async () => {
    const db = await seeded();
    db.connection
      .prepare("INSERT INTO request_content (node_id, content, created_by) VALUES ('f1', 'not json', 'Ann')")
      .run();
    expect(find(db, 'invoices').map((hit) => hit.id)).toContain('f1');
    db.dispose();
  });

  it('Given an upsert of an existing node, when its name changes, then the index follows (restore and revert write nodes this way)', async () => {
    const db = await seeded();
    db.connection
      .prepare(
        `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, method, protocol, created_at, modified_at)
         VALUES ('r2', 'w', 'c1', 'request', 'Settle', 0, '', '[]', '', 'POST', 'http', ?, ?)
         ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
      )
      .run(now, now);
    expect(find(db, 'settle').map((hit) => hit.id)).toEqual(['r2']);
    expect(find(db, 'pay.example').map((hit) => hit.id)).toEqual(['r2']);
    db.dispose();
  });

  it('Given elements that exist before the index, when the migration runs, then they are indexed from the start', async () => {
    const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
    db.connection
      .prepare("INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p', 'Ann', 0, ?)")
      .run(now);
    db.connection
      .prepare(
        `INSERT INTO workspace (id, profile_id, name, description, template, favourite, tags, created_at, last_opened_at)
         VALUES ('w', 'p', 'Main', '', 'blank', 0, '[]', ?, ?)`,
      )
      .run(now, now);
    addNode(db.connection, { id: 'c1', kind: 'collection', name: 'Legacy' });
    addNode(db.connection, { id: 'r1', kind: 'request', name: 'Old call', parent: 'c1', method: 'GET' });
    setContent(db.connection, 'r1', { url: 'https://old.example.test/', headers: [], body: { mode: 'none' } });
    db.connection.exec(searchMigrations.map((migration) => migration.sql).join('\n'));
    expect(find(db, 'legacy').map((hit) => hit.id)).toEqual(['c1']);
    expect(find(db, 'old.example').map((hit) => hit.id)).toEqual(['r1']);
    db.dispose();
  });

  it('Given 10,000 elements, when searched, then the first results come within 200 ms', async () => {
    const db = await database();
    addNode(db.connection, { id: 'root', kind: 'collection', name: 'Big' });
    const insert = db.connection.prepare(
      `INSERT INTO collection_node (id, workspace_id, parent_id, kind, name, position, description, tags, status, method, protocol, created_at, modified_at)
       VALUES (?, 'w', 'root', 'request', ?, ?, '', '[]', '', 'GET', 'http', ?, ?)`,
    );
    db.connection.transaction(() => {
      for (let index = 0; index < 10_000; index += 1) {
        insert.run(
          `n${String(index)}`,
          `Request number ${String(index)} for endpoint${String(index % 97)}`,
          index,
          now,
          now,
        );
      }
    })();
    find(db, 'endpoint5');
    const started = performance.now();
    const hits = find(db, 'endpoint5');
    const elapsed = performance.now() - started;
    expect(hits.length).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(200);
    db.dispose();
  });
});
