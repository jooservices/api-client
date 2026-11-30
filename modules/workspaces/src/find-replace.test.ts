import { profileMigrations } from '@api-client/profiles';
import {
  newHttpRequest,
  parseSavedRequest,
  serializeRequest,
  withBody,
  withHeaders,
  withUrl,
} from '@api-client/requests';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  ChangelogService,
  CollectionService,
  FindError,
  FindReplaceService,
  SavedRequestService,
  SqliteActivityLog,
  SqliteChangeNotices,
  SqliteChangelogRepository,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteExampleRepository,
  SqliteNodeRepository,
  SqliteRequestContentRepository,
  SqliteTransaction,
  SqliteUndoRecords,
  SqliteWorkspaceRepository,
  WorkspaceService,
  compilePattern,
  countMatches,
  replaceText,
  sampleOf,
  workspaceMigrations,
  type FindSpec,
} from './index.js';

const spec = (over: Partial<FindSpec> = {}): FindSpec => ({
  find: 'api.test',
  replace: 'api.prod',
  regex: false,
  caseSensitive: false,
  wholeWord: false,
  fields: [],
  kinds: [],
  scopeId: undefined,
  ...over,
});

const problem = (action: () => unknown): string => {
  try {
    action();
  } catch (error) {
    if (error instanceof FindError) return error.problem;
  }
  throw new Error('A FindError was expected.');
};

describe('find and replace text rules', () => {
  it('Given plain text with special characters, when compiled, then it is matched literally and case is ignored by default', () => {
    const pattern = compilePattern(spec({ find: 'a.b' }));
    expect(countMatches('A.B a.b axb', pattern)).toBe(2);
    expect(countMatches('A.B a.b', compilePattern(spec({ find: 'a.b', caseSensitive: true })))).toBe(1);
  });

  it('Given whole word, when compiled, then only separate words match', () => {
    const pattern = compilePattern(spec({ find: 'id', wholeWord: true }));
    expect(countMatches('id userid id_x (id)', pattern)).toBe(2);
  });

  it('Given a regular expression, when replaced, then groups can be used in the replacement', () => {
    const options = spec({ find: '/v(\\d+)/', regex: true, replace: '/api/v$1/' });
    expect(replaceText('GET /v2/users', compilePattern(options), options)).toBe('GET /api/v2/users');
  });

  it('Given a literal replacement with dollar signs, when replaced, then they are kept as typed', () => {
    const options = spec({ find: 'price', replace: '$1 and $&' });
    expect(replaceText('price', compilePattern(options), options)).toBe('$1 and $&');
  });

  it('Given empty text, an invalid pattern or a pattern that matches nothing, when compiled, then each is refused with its reason', () => {
    expect(problem(() => compilePattern(spec({ find: '' })))).toBe('EMPTY');
    expect(problem(() => compilePattern(spec({ find: '(', regex: true })))).toBe('INVALID_PATTERN');
    expect(problem(() => compilePattern(spec({ find: 'a*', regex: true })))).toBe('MATCHES_EMPTY_TEXT');
  });

  it('Given multi-line text, when sampled, then the first line with a match is shown as it is and as it becomes; a long line is cut', () => {
    const options = spec({ find: 'x', replace: 'y' });
    const pattern = compilePattern(options);
    expect(sampleOf('one\nax\nbx', pattern, options)).toEqual({ before: 'ax', after: 'ay' });
    expect(sampleOf('none', pattern, options)).toBeUndefined();
    const long = sampleOf(`${'a'.repeat(200)}x`, pattern, options);
    expect(long?.before.endsWith('…')).toBe(true);
  });
});

interface Rig {
  readonly db: TestDatabase;
  readonly workspaceId: string;
  readonly find: FindReplaceService;
  readonly changelog: ChangelogService;
  readonly tree: CollectionService;
  readonly saved: SavedRequestService;
  readonly contents: SqliteRequestContentRepository;
}

async function rig(): Promise<Rig> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  const c = db.connection;
  c.prepare(
    "INSERT INTO profile (id, name, is_temporary, created_at) VALUES ('p1', 'p1', 0, '2026-01-01T00:00:00.000Z')",
  ).run();
  let n = 0;
  let now = new Date('2026-11-30T10:00:00Z').getTime();
  const clock = {
    now: () => {
      now += 60_000;
      return new Date(now);
    },
  };
  const ids = { next: () => `id${String((n += 1))}` };
  const nodes = new SqliteNodeRepository(c);
  const contents = new SqliteRequestContentRepository(c);
  const activity = new SqliteActivityLog(c);
  const workspaceId = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(c),
    documents: new SqliteDocumentRepository(c),
    elements: new SqliteElementRepository(c),
    activity,
    clock,
    ids,
  }).create('p1', { name: 'Alpha', description: '', template: 'blank' }).id;
  const changelog = new ChangelogService({
    nodes,
    contents,
    entries: new SqliteChangelogRepository(c),
    undo: new SqliteUndoRecords(c),
    notices: new SqliteChangeNotices(c),
    transaction: new SqliteTransaction(c),
    clock,
    ids,
  });
  return {
    db,
    workspaceId,
    changelog,
    contents,
    find: new FindReplaceService({ nodes, contents, changelog, clock }),
    tree: new CollectionService({ nodes, activity, clock, ids }),
    saved: new SavedRequestService({ nodes, contents, examples: new SqliteExampleRepository(c), activity, clock, ids }),
  };
}

function saveRequest(
  r: Rig,
  parentId: string,
  name: string,
  url: string,
  extra: (request: ReturnType<typeof newHttpRequest>) => ReturnType<typeof newHttpRequest> = (x) => x,
): string {
  const request = extra(withUrl({ ...newHttpRequest(), name }, url));
  return r.saved.save({
    parentId,
    name,
    description: '',
    method: 'GET',
    content: serializeRequest(request),
    createdBy: 'Ann',
  }).id;
}

const contentOf = (r: Rig, id: string) => parseSavedRequest(r.contents.find(id)?.content ?? '');

async function seeded(): Promise<{ r: Rig; c1: string; c2: string; a: string; b: string; d: string }> {
  const r = await rig();
  const c1 = r.tree.createCollection(r.workspaceId, 'Orders api.test').id;
  const c2 = r.tree.createCollection(r.workspaceId, 'Billing').id;
  const a = saveRequest(r, c1, 'List', 'https://api.test/orders', (request) =>
    withBody(withHeaders(request, [{ enabled: true, key: 'X-Host', value: 'api.test', description: '' }]), {
      schemaVersion: 1,
      mode: 'raw',
      language: 'json',
      text: '{"base":"api.test","other":1}',
      allowComments: false,
    }),
  );
  const b = saveRequest(r, c1, 'Create', 'https://api.test/orders/new');
  const d = saveRequest(r, c2, 'Charge', 'https://api.test/charge');
  r.tree.setDescription(b, 'Calls api.test directly');
  return { r, c1, c2, a, b, d };
}

describe('find and replace service', () => {
  it('Given elements that hold the text, when previewed, then matches are grouped by element and field with a before and after sample', async () => {
    const { r, a } = await seeded();
    const preview = r.find.preview(r.workspaceId, spec(), new Set());
    const forA = preview.matches.filter((match) => match.elementId === a).map((match) => [match.field, match.count]);
    expect(forA).toEqual([
      ['url', 1],
      ['headers', 1],
      ['body', 1],
    ]);
    expect(preview.matches.find((match) => match.field === 'name')).toMatchObject({
      name: 'Orders api.test',
      after: 'Orders api.prod',
    });
    expect(preview.total).toBe(preview.matches.reduce((sum, match) => sum + match.count, 0));
    expect(preview.elements).toBe(4);
    r.db.dispose();
  });

  it('Given a field and kind and scope filter, when previewed, then only those elements and fields are looked at', async () => {
    const { r, c2, b } = await seeded();
    expect(
      r.find.preview(r.workspaceId, spec({ fields: ['description'] }), new Set()).matches.map((m) => m.elementId),
    ).toEqual([b]);
    expect(
      r.find.preview(r.workspaceId, spec({ kinds: ['collection'] }), new Set()).matches.map((m) => m.kind),
    ).toEqual(['collection']);
    expect(r.find.preview(r.workspaceId, spec({ scopeId: c2 }), new Set()).matches.map((m) => m.name)).toEqual([
      'Charge',
    ]);
    r.db.dispose();
  });

  it('Given a body with several texts, when previewed, then form rows, text parts and GraphQL are searched and files are left alone', async () => {
    const r = await rig();
    const c = r.tree.createCollection(r.workspaceId, 'C').id;
    saveRequest(r, c, 'Form', 'https://x.test', (request) =>
      withBody(request, {
        schemaVersion: 1,
        mode: 'formData',
        fields: [
          { enabled: true, key: 'host', kind: 'text', value: 'api.test', files: [], contentType: '', description: '' },
          {
            enabled: true,
            key: 'api.test',
            kind: 'file',
            value: '',
            files: ['/tmp/api.test'],
            contentType: '',
            description: '',
          },
        ],
      }),
    );
    saveRequest(r, c, 'Gql', 'https://x.test', (request) =>
      withBody(request, { schemaVersion: 1, mode: 'graphql', query: '{ api.test }', variables: '{"h":"api.test"}' }),
    );
    saveRequest(r, c, 'Enc', 'https://x.test', (request) =>
      withBody(request, {
        schemaVersion: 1,
        mode: 'urlEncoded',
        rows: [{ enabled: true, key: 'u', value: 'api.test', description: '' }],
      }),
    );
    saveRequest(r, c, 'Bin', 'https://x.test', (request) =>
      withBody(request, { schemaVersion: 1, mode: 'binary', path: '/tmp/api.test' }),
    );
    const counts = r.find
      .preview(r.workspaceId, spec({ fields: ['body'] }), new Set())
      .matches.map((m) => [m.name, m.count]);
    expect(counts).toEqual([
      ['Form', 1],
      ['Gql', 2],
      ['Enc', 1],
    ]);
    r.db.dispose();
  });

  it('Given elements with unsaved edits, when previewed and replaced, then they are listed and skipped', async () => {
    const { r, a, b } = await seeded();
    const unsaved = new Set([a]);
    const preview = r.find.preview(r.workspaceId, spec(), unsaved);
    expect(preview.skipped).toEqual([{ id: a, name: 'List' }]);
    expect(preview.matches.filter((match) => match.skipped).every((match) => match.elementId === a)).toBe(true);
    const result = r.find.replace(r.workspaceId, spec(), undefined, unsaved, 'Ann');
    expect(result.skipped).toEqual([{ id: a, name: 'List' }]);
    expect(contentOf(r, a)?.url).toContain('api.test');
    expect(contentOf(r, b)?.url).toContain('api.prod');
    r.db.dispose();
  });

  it('Given a replace of everything, when run, then names, descriptions, URLs, headers and bodies change and it is one entry per collection', async () => {
    const { r, c1, c2, a, b } = await seeded();
    const result = r.find.replace(r.workspaceId, spec(), undefined, new Set(), 'Ann');
    expect(result.elements).toBe(4);
    expect(result.entryIds).toHaveLength(2);
    expect(result.replaced).toBeGreaterThanOrEqual(7);
    const changed = contentOf(r, a);
    expect(changed?.url).toBe('https://api.prod/orders');
    expect(changed?.headers[0]?.value).toBe('api.prod');
    expect(changed?.body).toMatchObject({ mode: 'raw', text: '{"base":"api.prod","other":1}' });
    const nodes = r.tree.tree(r.workspaceId);
    expect(nodes.find((node) => node.id === c1)?.name).toBe('Orders api.prod');
    expect(nodes.find((node) => node.id === b)?.description).toBe('Calls api.prod directly');
    expect(r.changelog.list(c1, 1)[0]?.summary).toBe('Replaced "api.test" with "api.prod" in 4 elements');
    expect(r.changelog.list(c2, 1)).toHaveLength(1);
    r.db.dispose();
  });

  it('Given a selection, when replaced, then only the selected fields of the selected elements change', async () => {
    const { r, a, b } = await seeded();
    const result = r.find.replace(r.workspaceId, spec(), [{ elementId: a, field: 'url' }], new Set(), 'Ann');
    expect(result.elements).toBe(1);
    expect(contentOf(r, a)?.url).toBe('https://api.prod/orders');
    expect(contentOf(r, a)?.headers[0]?.value).toBe('api.test');
    expect(contentOf(r, b)?.url).toBe('https://api.test/orders/new');
    r.db.dispose();
  });

  it('Given a replace that changes nothing, when run, then no entry is written', async () => {
    const { r } = await seeded();
    const result = r.find.replace(r.workspaceId, spec({ find: 'zzz' }), undefined, new Set(), 'Ann');
    expect(result).toEqual({ replaced: 0, elements: 0, skipped: [], entryIds: [] });
    r.db.dispose();
  });

  it('Given a replace, when it is undone, then every collection returns to how it was and the undo is recorded as a new entry', async () => {
    const { r, c1, c2, a } = await seeded();
    const before = JSON.stringify(r.tree.tree(r.workspaceId).map((node) => [node.id, node.name, node.description]));
    const result = r.find.replace(r.workspaceId, spec(), undefined, new Set(), 'Ann');
    r.find.undo(result.entryIds, 'Ann');
    expect(JSON.stringify(r.tree.tree(r.workspaceId).map((node) => [node.id, node.name, node.description]))).toBe(
      before,
    );
    expect(contentOf(r, a)?.url).toBe('https://api.test/orders');
    expect(r.changelog.list(c1, 5).map((entry) => entry.summary)[0]).toMatch(/^Undid the change of /);
    expect(r.changelog.list(c2, 5)).toHaveLength(2);
    r.db.dispose();
  });

  it('Given an invalid pattern, when previewed or replaced, then it is refused', async () => {
    const { r } = await seeded();
    expect(problem(() => r.find.preview(r.workspaceId, spec({ find: '(', regex: true }), new Set()))).toBe(
      'INVALID_PATTERN',
    );
    expect(problem(() => r.find.replace(r.workspaceId, spec({ find: '' }), undefined, new Set(), 'Ann'))).toBe('EMPTY');
    r.db.dispose();
  });

  it('Given a request without saved content, when previewed, then only its name and description are searched', async () => {
    const r = await rig();
    const c = r.tree.createCollection(r.workspaceId, 'C').id;
    r.tree.addRequest(c, 'api.test ping');
    expect(r.find.preview(r.workspaceId, spec(), new Set()).matches.map((match) => match.field)).toEqual(['name']);
    r.db.dispose();
  });

  it('Given content that is not a saved request, when previewed, then the element is searched by name only', async () => {
    const r = await rig();
    const c = r.tree.createCollection(r.workspaceId, 'C').id;
    const request = r.tree.addRequest(c, 'api.test ping');
    r.contents.save(request.id, 'not json api.test', 'Ann');
    expect(r.find.preview(r.workspaceId, spec(), new Set()).matches.map((match) => match.field)).toEqual(['name']);
    r.db.dispose();
  });

  it('Given an undo of an unknown entry, when run, then it is refused', async () => {
    const r = await rig();
    expect(() => {
      r.find.undo(['nothing'], 'Ann');
    }).toThrow('The change does not exist.');
    r.db.dispose();
  });
});
