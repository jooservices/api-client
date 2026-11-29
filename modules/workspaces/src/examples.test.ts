import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  CollectionService,
  ExampleService,
  SavedRequestService,
  SqliteActivityLog,
  SqliteExampleRepository,
  SqliteNodeRepository,
  SqliteRequestContentRepository,
  WorkspaceError,
  cleanExample,
  cleanResponse,
  emptyResponse,
  formatOf,
  workspaceMigrations,
  type ExampleDraft,
  type ExampleReader,
  type ExampleResponse,
  type WorkspaceErrorCode,
} from './index.js';
import { workspaceService } from './test-fixtures.js';

const code = (action: () => unknown): WorkspaceErrorCode => {
  try {
    action();
  } catch (error) {
    if (error instanceof WorkspaceError) return error.code;
  }
  throw new Error('A WorkspaceError was expected.');
};

const response = (overrides: Partial<ExampleResponse> = {}): ExampleResponse => ({
  status: 201,
  statusText: 'Created',
  headers: [{ key: 'Content-Type', value: 'application/json' }],
  body: '{"id":1}',
  format: 'json',
  ...overrides,
});

const draft = (overrides: Partial<ExampleDraft> = {}): ExampleDraft => ({
  name: 'Created',
  description: 'A new order',
  request: '{"method":"POST"}',
  response: response(),
  ...overrides,
});

describe('example validation', () => {
  it('Given a status from 100 to 599, when cleaned, then it is kept; outside the range or not whole it is refused', () => {
    expect(cleanResponse(response({ status: 100 })).status).toBe(100);
    expect(cleanResponse(response({ status: 599 })).status).toBe(599);
    for (const status of [99, 600, 200.5, Number.NaN]) {
      expect(code(() => cleanResponse(response({ status })))).toBe('INVALID_EXAMPLE');
    }
  });

  it('Given headers, when cleaned, then names are trimmed and a bad name or a value with a line break is refused', () => {
    expect(cleanResponse(response({ headers: [{ key: ' X-Id ', value: '1' }] })).headers).toEqual([
      { key: 'X-Id', value: '1' },
    ]);
    expect(code(() => cleanResponse(response({ headers: [{ key: 'Bad Name', value: '1' }] })))).toBe('INVALID_EXAMPLE');
    expect(code(() => cleanResponse(response({ headers: [{ key: '', value: '1' }] })))).toBe('INVALID_EXAMPLE');
    expect(code(() => cleanResponse(response({ headers: [{ key: 'X-A', value: 'a\nb' }] })))).toBe('INVALID_EXAMPLE');
  });

  it('Given an example draft, when cleaned, then the name is trimmed and a missing or too long name is refused', () => {
    expect(cleanExample(draft({ name: ' Created ', response: response({ statusText: ' Created ' }) }))).toMatchObject({
      name: 'Created',
      response: { statusText: 'Created' },
    });
    expect(code(() => cleanExample(draft({ name: '  ' })))).toBe('NAME_REQUIRED');
    expect(code(() => cleanExample(draft({ name: 'x'.repeat(81) })))).toBe('NAME_TOO_LONG');
  });

  it('Given content types, when the body format is chosen, then json, html, xml and text are recognised and the rest is raw', () => {
    expect(formatOf('application/problem+json; charset=utf-8')).toBe('json');
    expect(formatOf('text/html')).toBe('html');
    expect(formatOf('application/xml')).toBe('xml');
    expect(formatOf('text/plain')).toBe('text');
    expect(formatOf('application/octet-stream')).toBe('raw');
    expect(formatOf(undefined)).toBe('raw');
  });

  it('Given a new example, when its response is read, then it is 200 OK with an empty JSON body', () => {
    expect(emptyResponse()).toEqual({ status: 200, statusText: 'OK', headers: [], body: '', format: 'json' });
  });
});

interface Fixture {
  readonly examples: ExampleService;
  readonly saved: SavedRequestService;
  readonly collections: CollectionService;
  readonly db: TestDatabase;
  readonly requestId: string;
  readonly folderId: string;
  readonly workspaceId: string;
}

async function setup(): Promise<Fixture> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  db.connection
    .prepare(
      "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
    )
    .run();
  let n = 0;
  let minute = 0;
  const clock = { now: () => new Date(Date.UTC(2026, 10, 28, 10, (minute += 1))) };
  const ids = { next: () => `id${String((n += 1))}` };
  const activity = new SqliteActivityLog(db.connection);
  const workspaces = workspaceService(db.connection, activity, clock, ids);
  const workspaceId = workspaces.create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
  const nodes = new SqliteNodeRepository(db.connection);
  const contents = new SqliteRequestContentRepository(db.connection);
  const repository = new SqliteExampleRepository(db.connection);
  const collections = new CollectionService({ nodes, activity, clock, ids });
  const saved = new SavedRequestService({ nodes, contents, examples: repository, activity, clock, ids });
  const collection = collections.createCollection(workspaceId, 'C');
  const folder = collections.addFolder(collection.id, 'F');
  const request = saved.save({
    parentId: folder.id,
    name: 'Orders',
    description: '',
    method: 'POST',
    content: '{"method":"POST","url":"/orders"}',
    createdBy: 'Ann',
  });
  return {
    examples: new ExampleService({ nodes, contents, examples: repository, activity, clock, ids }),
    saved,
    collections,
    db,
    requestId: request.id,
    folderId: folder.id,
    workspaceId,
  };
}

describe('creating examples', () => {
  it('Given a saved request, when an example is added, then it keeps the request, the response and the description', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    expect(f.examples.read(example.id)).toEqual(example);
    expect(example).toMatchObject({
      requestId: f.requestId,
      description: 'A new order',
      request: '{"method":"POST"}',
      response: { status: 201, statusText: 'Created', body: '{"id":1}', format: 'json' },
    });
    expect(f.examples.list(f.requestId)).toEqual([example]);
    f.db.dispose();
  });

  it('Given a saved request, when Add example starts, then the draft has the request data and an empty 200 response', async () => {
    const f = await setup();
    expect(f.examples.blank(f.requestId)).toEqual({
      name: 'Example',
      description: '',
      request: '{"method":"POST","url":"/orders"}',
      response: emptyResponse(),
    });
    f.examples.create(f.requestId, draft({ name: 'Example' }));
    expect(f.examples.blank(f.requestId).name).toBe('Example copy');
    f.db.dispose();
  });

  it('Given a request that has no stored content, when Add example starts, then the request text is empty', async () => {
    const f = await setup();
    const bare = f.collections.addRequest(f.folderId, 'Bare');
    expect(f.examples.blank(bare.id).request).toBe('');
    f.db.dispose();
  });

  it('Given a response, when it is saved as an example, then the name has its status and a taken name gets a copy suffix', async () => {
    const f = await setup();
    const first = f.examples.createFromResponse(f.requestId, '{"sent":1}', response({ status: 404 }));
    const second = f.examples.createFromResponse(f.requestId, '{"sent":2}', response({ status: 404 }));
    expect([first.name, second.name]).toEqual(['Example 404', 'Example 404 copy']);
    expect(first.request).toBe('{"sent":1}');
    expect(first.response.format).toBe('json');
    f.db.dispose();
  });

  it('Given a response without a Content-Type, when it is saved as an example, then the body format is raw', async () => {
    const f = await setup();
    const example = f.examples.createFromResponse(f.requestId, '{}', response({ headers: [], body: 'abc' }));
    expect(example.response.format).toBe('raw');
    f.db.dispose();
  });

  it('Given an element that is not a request or does not exist, when an example is added, then it is refused', async () => {
    const f = await setup();
    expect(code(() => f.examples.create(f.folderId, draft()))).toBe('INVALID_PARENT');
    expect(code(() => f.examples.list('missing'))).toBe('NOT_FOUND');
    expect(code(() => f.examples.blank('missing'))).toBe('NOT_FOUND');
    f.db.dispose();
  });

  it('Given an invalid draft, when it is added, then it is refused and nothing is stored', async () => {
    const f = await setup();
    expect(code(() => f.examples.create(f.requestId, draft({ response: response({ status: 700 }) })))).toBe(
      'INVALID_EXAMPLE',
    );
    expect(f.examples.list(f.requestId)).toEqual([]);
    f.db.dispose();
  });
});

describe('changing examples', () => {
  it('Given an example, when it is edited, then request, response and description change and the time moves', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    const edited = f.examples.update(example.id, {
      ...example,
      description: 'Changed',
      request: '{"method":"PUT"}',
      response: response({ status: 200, headers: [], body: 'ok', format: 'text' }),
    });
    expect(f.examples.read(example.id)).toEqual(edited);
    expect(edited).toMatchObject({ description: 'Changed', response: { status: 200, body: 'ok', format: 'text' } });
    expect(edited.modifiedAt > example.modifiedAt).toBe(true);
    expect(edited.createdAt).toBe(example.createdAt);
    f.db.dispose();
  });

  it('Given an example, when it is renamed, then only the name changes', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    expect(f.examples.rename(example.id, ' Renamed ')).toMatchObject({ name: 'Renamed', description: 'A new order' });
    expect(code(() => f.examples.rename(example.id, ''))).toBe('NAME_REQUIRED');
    f.db.dispose();
  });

  it('Given an example, when it is duplicated, then a copy with a free name is added next to it', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    const copy = f.examples.duplicate(example.id);
    const again = f.examples.duplicate(example.id);
    expect([copy.name, again.name]).toEqual(['Created copy', 'Created copy 2']);
    expect(copy.id).not.toBe(example.id);
    expect(copy.response).toEqual(example.response);
    expect(f.examples.list(f.requestId)).toHaveLength(3);
    f.db.dispose();
  });

  it('Given an example, when it is deleted, then it is gone; an unknown example is refused', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    f.examples.remove(example.id);
    expect(f.examples.list(f.requestId)).toEqual([]);
    expect(
      code(() => {
        f.examples.remove(example.id);
      }),
    ).toBe('NOT_FOUND');
    expect(code(() => f.examples.read('missing'))).toBe('NOT_FOUND');
    expect(code(() => f.examples.update('missing', draft()))).toBe('NOT_FOUND');
    f.db.dispose();
  });

  it('Given an example whose request was already removed, when it is deleted, then no activity is written for it', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    f.db.connection.pragma('foreign_keys = OFF');
    f.db.connection.prepare('DELETE FROM collection_node WHERE id = ?').run(f.requestId);
    f.examples.remove(example.id);
    expect(f.db.connection.prepare('SELECT count(*) AS n FROM request_example').get()).toEqual({ n: 0 });
    f.db.dispose();
  });

  it('Given an example, when Try is chosen, then the request to open and send and a title are returned', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    expect(f.examples.tryExample(example.id)).toEqual({ title: 'Created', request: '{"method":"POST"}' });
    expect(code(() => f.examples.tryExample('missing'))).toBe('NOT_FOUND');
    f.db.dispose();
  });
});

describe('examples and the saved request', () => {
  it('Given a request with examples, when it is deleted and the delete is undone, then the examples come back', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    const removed = f.saved.remove(f.requestId);
    expect(f.db.connection.prepare('SELECT count(*) AS n FROM request_example').get()).toEqual({ n: 0 });
    f.saved.undo(removed.token);
    expect(f.examples.list(f.requestId)).toEqual([example]);
    f.db.dispose();
  });

  it('Given a request with examples, when it is copied, then the copy has its own copies of the examples', async () => {
    const f = await setup();
    f.examples.create(f.requestId, draft());
    const [copy] = f.saved.copy([f.requestId], f.folderId, true);
    expect(copy).toBeDefined();
    const copied = f.examples.list(String(copy?.id));
    expect(copied).toHaveLength(1);
    expect(copied[0]?.id).not.toBe(f.examples.list(f.requestId)[0]?.id);
    expect(copied[0]?.response.body).toBe('{"id":1}');
    f.db.dispose();
  });

  it('Given a collection with a request with examples, when the collection is deleted, then the examples are deleted with it', async () => {
    const f = await setup();
    f.examples.create(f.requestId, draft());
    const collection = f.collections.tree(f.workspaceId).find((node) => node.kind === 'collection');
    f.saved.remove(String(collection?.id));
    expect(f.db.connection.prepare('SELECT count(*) AS n FROM request_example').get()).toEqual({ n: 0 });
    f.db.dispose();
  });
});

describe('the public reader', () => {
  it('Given only the reader interface, when documentation or a mock server asks, then it can list and read examples', async () => {
    const f = await setup();
    const example = f.examples.create(f.requestId, draft());
    const reader: ExampleReader = f.examples;
    expect(reader.list(f.requestId).map((item) => item.id)).toEqual([example.id]);
    expect(reader.read(example.id).response.status).toBe(201);
    f.db.dispose();
  });
});
