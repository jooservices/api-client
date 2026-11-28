import { profileMigrations } from '@api-client/profiles';
import { createTestDatabase, type TestDatabase } from '@api-client/testing';
import { describe, expect, it } from 'vitest';
import {
  MAX_NAME_LENGTH,
  SqliteActivityLog,
  SqliteDocumentRepository,
  SqliteElementRepository,
  SqliteWorkspaceRepository,
  TEMPLATES,
  WorkspaceError,
  WorkspaceService,
  cleanName,
  cleanTags,
  copyName,
  templateById,
  workspaceMigrations,
  type TemplateId,
  type WorkspaceErrorCode,
} from './index.js';

function failure(action: () => unknown): WorkspaceError {
  try {
    action();
  } catch (error) {
    if (error instanceof WorkspaceError) return error;
  }
  throw new Error('A WorkspaceError was expected.');
}

const code = (action: () => unknown): WorkspaceErrorCode => failure(action).code;

interface Fixture {
  readonly service: WorkspaceService;
  readonly db: TestDatabase;
  readonly tick: () => void;
}

async function setup(): Promise<Fixture> {
  const db = await createTestDatabase([...profileMigrations, ...workspaceMigrations]);
  for (const id of ['p1', 'p2']) {
    db.connection
      .prepare("INSERT INTO profile (id, name, is_temporary, created_at) VALUES (?, ?, 0, '2026-01-01T00:00:00.000Z')")
      .run(id, id);
  }
  let seconds = 0;
  let n = 0;
  const service = new WorkspaceService({
    workspaces: new SqliteWorkspaceRepository(db.connection),
    documents: new SqliteDocumentRepository(db.connection),
    elements: new SqliteElementRepository(db.connection),
    activity: new SqliteActivityLog(db.connection),
    clock: { now: () => new Date(Date.UTC(2026, 10, 28, 10, 0, seconds)) },
    ids: { next: () => `id${String((n += 1))}` },
  });
  return {
    service,
    db,
    tick: () => {
      seconds += 1;
    },
  };
}

const blank = { name: 'Alpha', description: '', template: 'blank' as TemplateId };

describe('rules and templates', () => {
  it('Given names, when cleaned, then they are trimmed and the empty and the too long are refused', () => {
    expect(cleanName('  Alpha  ')).toBe('Alpha');
    expect(code(() => cleanName('   '))).toBe('NAME_REQUIRED');
    expect(code(() => cleanName('x'.repeat(MAX_NAME_LENGTH + 1)))).toBe('NAME_TOO_LONG');
    expect(cleanName('x'.repeat(MAX_NAME_LENGTH))).toHaveLength(MAX_NAME_LENGTH);
  });

  it('Given tags, when cleaned, then they are trimmed, lower-case, unique and without empty values', () => {
    expect(cleanTags([' API ', 'api', '', 'Web'])).toEqual(['api', 'web']);
  });

  it('Given taken names, when a copy name is chosen, then the first free "copy" name is used', () => {
    expect(copyName('A', () => false)).toBe('A copy');
    expect(copyName('A', (name) => name === 'A copy')).toBe('A copy 2');
    expect(copyName('A', (name) => name !== 'A copy 3')).toBe('A copy 3');
  });

  it('Given the templates, when read, then there are four with distinct ids and a README, and blank has no elements', () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(['blank', 'api-testing', 'api-design', 'mock-first']);
    expect(new Set(TEMPLATES.map((t) => t.readme)).size).toBe(4);
    expect(templateById('blank').elements).toEqual([]);
    expect(templateById('api-testing').elements.map((e) => e.kind)).toEqual(['collection', 'environment']);
    expect(templateById('api-design').elements).toHaveLength(1);
    expect(templateById('mock-first').label).toBe('Mock-first');
  });

  it('Given an unknown template id, when looked up, then it throws', () => {
    expect(() => templateById('nope' as TemplateId)).toThrow('Unknown template nope');
  });
});

describe('workspace invariants', () => {
  it('Given a profile without workspaces, when listed, then a blank default one is created once', async () => {
    const { service, db } = await setup();
    expect(service.list('p1').all.map((w) => w.name)).toEqual(['My Workspace']);
    expect(service.list('p1').all).toHaveLength(1);
    db.dispose();
  });

  it('Given a name used in the same profile, when creating or renaming, then it is refused ignoring case; another profile may reuse it', async () => {
    const { service, db } = await setup();
    const alpha = service.create('p1', blank);
    expect(code(() => service.create('p1', { ...blank, name: 'ALPHA' }))).toBe('NAME_TAKEN');
    const beta = service.create('p1', { ...blank, name: 'Beta' });
    expect(code(() => service.rename(beta.id, 'alpha'))).toBe('NAME_TAKEN');
    expect(service.rename(alpha.id, 'ALPHA').name).toBe('ALPHA');
    expect(service.create('p2', blank).name).toBe('Alpha');
    db.dispose();
  });

  it('Given the only workspace of a profile, when it is deleted, then it is refused', async () => {
    const { service, db } = await setup();
    const only = service.create('p1', blank);
    expect(
      code(() => {
        service.remove(only.id, 'Alpha');
      }),
    ).toBe('LAST_WORKSPACE');
    db.dispose();
  });

  it('Given two workspaces, when deleting, then the name must be typed exactly and then the workspace and its content are gone', async () => {
    const { service, db } = await setup();
    const first = service.create('p1', { ...blank, template: 'api-testing' });
    service.create('p1', { ...blank, name: 'Beta' });
    expect(
      code(() => {
        service.remove(first.id, 'alpha');
      }),
    ).toBe('CONFIRMATION_MISMATCH');
    service.remove(first.id, 'Alpha');
    for (const table of ['workspace_document', 'workspace_element', 'workspace_activity']) {
      expect(db.connection.prepare(`SELECT count(*) AS n FROM ${table} WHERE workspace_id = ?`).get(first.id)).toEqual({
        n: 0,
      });
    }
    expect(
      code(() => {
        service.remove(first.id, 'Alpha');
      }),
    ).toBe('NOT_FOUND');
    db.dispose();
  });
});

describe('create, edit and organise', () => {
  it('Given a template, when a workspace is created, then it gets the template README pinned and the starter elements', async () => {
    const { service, db } = await setup();
    const workspace = service.create('p1', { name: ' Tests ', description: ' About ', template: 'api-testing' });
    const overview = service.overview(workspace.id);
    expect(overview.workspace).toMatchObject({ name: 'Tests', description: 'About', template: 'api-testing' });
    expect(overview.readme).toMatchObject({ title: 'README', pinned: true });
    expect(overview.readme?.body).toContain('API testing');
    expect(overview.counts).toEqual({ collection: 1, environment: 1 });
    expect(overview.activity[0]?.text).toContain('API testing');
    db.dispose();
  });

  it('Given a workspace, when description, favourite, tags and settings change, then each is saved and logged', async () => {
    const { service, db } = await setup();
    const w = service.create('p1', blank);
    expect(service.setDescription(w.id, ' New ').description).toBe('New');
    expect(service.setFavourite(w.id, true).favourite).toBe(true);
    expect(service.setFavourite(w.id, false).favourite).toBe(false);
    expect(service.setTags(w.id, ['B', 'a', 'b']).tags).toEqual(['b', 'a']);
    expect(service.setSettings(w.id, { defaultEnvironment: 'Local', themeColor: '#336699' })).toMatchObject({
      defaultEnvironment: 'Local',
      themeColor: '#336699',
    });
    expect(
      service.setSettings(w.id, { defaultEnvironment: undefined, themeColor: undefined }).themeColor,
    ).toBeUndefined();
    const texts = service.overview(w.id).activity.map((a) => a.text);
    expect(texts).toContain('Marked as favourite');
    expect(texts).toContain('Removed from favourites');
    expect(texts).toContain('Tags changed');
    db.dispose();
  });

  it('Given an unknown id, when an operation needs the workspace, then NOT_FOUND is raised', async () => {
    const { service, db } = await setup();
    expect(code(() => service.rename('nope', 'X'))).toBe('NOT_FOUND');
    expect(code(() => service.open('nope'))).toBe('NOT_FOUND');
    expect(code(() => service.overview('nope'))).toBe('NOT_FOUND');
    expect(code(() => service.createDocument('nope', 'T', 'B'))).toBe('NOT_FOUND');
    expect(code(() => service.moveElements([], 'nope'))).toBe('NOT_FOUND');
    db.dispose();
  });

  it('Given workspaces, when listed with and without a filter, then favourites come first, recent ones by last opened and the filter matches names and tags', async () => {
    const { service, db, tick } = await setup();
    const a = service.create('p1', blank);
    tick();
    const b = service.create('p1', { ...blank, name: 'Beta' });
    tick();
    const c = service.create('p1', { ...blank, name: 'Gamma' });
    service.setTags(c.id, ['web']);
    service.setFavourite(b.id, true);
    tick();
    service.open(a.id);
    const lists = service.list('p1');
    expect(lists.recent.map((w) => w.name)).toEqual(['Alpha', 'Gamma', 'Beta']);
    expect(lists.all.map((w) => w.name)).toEqual(['Beta', 'Alpha', 'Gamma']);
    expect(service.list('p1', ' gam ').all.map((w) => w.name)).toEqual(['Gamma']);
    expect(service.list('p1', 'WEB').all.map((w) => w.name)).toEqual(['Gamma']);
    expect(service.list('p1', 'zzz')).toEqual({ recent: [], all: [] });
    db.dispose();
  });

  it('Given more than five workspaces with equal times, when listed, then recent shows five ordered by name', async () => {
    const { service, db } = await setup();
    for (const name of ['F', 'E', 'D', 'C', 'B', 'A']) service.create('p1', { ...blank, name });
    expect(service.list('p1').recent.map((w) => w.name)).toEqual(['A', 'B', 'C', 'D', 'E']);
    db.dispose();
  });
});

describe('duplicate', () => {
  it('Given a workspace with documents and elements, when duplicated twice, then the copies get free names, their own content and are not favourites', async () => {
    const { service, db } = await setup();
    const source = service.create('p1', { ...blank, template: 'mock-first' });
    service.setFavourite(source.id, true);
    service.setTags(source.id, ['x']);
    service.setSettings(source.id, { defaultEnvironment: 'Local', themeColor: '#336699' });
    const first = service.duplicate(source.id);
    const second = service.duplicate(source.id);
    expect([first.name, second.name]).toEqual(['Alpha copy', 'Alpha copy 2']);
    expect(first).toMatchObject({ favourite: false, tags: ['x'], template: 'mock-first', defaultEnvironment: 'Local' });
    const overview = service.overview(first.id);
    expect(overview.documents).toHaveLength(1);
    expect(overview.counts).toEqual({ collection: 1, environment: 1 });
    expect(service.overview(source.id).elements.map((e) => e.id)).not.toEqual(overview.elements.map((e) => e.id));
    db.dispose();
  });
});

describe('documents', () => {
  it('Given a workspace, when documents are created, edited and pinned, then one is pinned at a time and shown as the readme', async () => {
    const { service, db } = await setup();
    const w = service.create('p1', blank);
    const notes = service.createDocument(w.id, ' Notes ', 'body');
    const untitled = service.createDocument(w.id, '  ', '');
    expect(notes.title).toBe('Notes');
    expect(untitled.title).toBe('Untitled');
    expect(service.overview(w.id).readme?.title).toBe('README');
    service.pinDocument(notes.id);
    expect(service.overview(w.id).readme?.id).toBe(notes.id);
    expect(service.overview(w.id).documents.filter((d) => d.pinned)).toHaveLength(1);
    expect(service.updateDocument(notes.id, ' Renamed ', 'new body')).toMatchObject({
      title: 'Renamed',
      body: 'new body',
      pinned: true,
    });
    expect(service.updateDocument(notes.id, '  ', 'again').title).toBe('Renamed');
    expect(code(() => service.pinDocument('nope'))).toBe('NOT_FOUND');
    expect(code(() => service.updateDocument('nope', 'a', 'b'))).toBe('NOT_FOUND');
    db.dispose();
  });

  it('Given a workspace without a pinned document, when the overview is read, then there is no readme', async () => {
    const { service, db } = await setup();
    const w = service.create('p1', blank);
    const [readme] = service.overview(w.id).documents;
    db.connection.prepare('UPDATE workspace_document SET pinned = 0 WHERE id = ?').run(readme?.id);
    expect(service.overview(w.id).readme).toBeUndefined();
    db.dispose();
  });
});

describe('moving and copying elements', () => {
  it('Given elements, when moved to another workspace, then they leave the source and keep their ids', async () => {
    const { service, db } = await setup();
    const from = service.create('p1', { ...blank, template: 'api-testing' });
    const to = service.create('p1', { ...blank, name: 'Beta' });
    const ids = service.overview(from.id).elements.map((e) => e.id);
    expect(service.moveElements([...ids, 'unknown'], to.id)).toBe(2);
    expect(service.overview(from.id).elements).toEqual([]);
    expect(service.overview(to.id).elements.map((e) => e.id)).toEqual(ids);
    expect(service.overview(to.id).activity[0]?.text).toBe('2 element(s) moved in');
    db.dispose();
  });

  it('Given elements, when copied to another workspace, then the source keeps them and the copies have new ids', async () => {
    const { service, db } = await setup();
    const from = service.create('p1', { ...blank, template: 'api-design' });
    const to = service.create('p1', { ...blank, name: 'Beta' });
    const ids = service.overview(from.id).elements.map((e) => e.id);
    expect(service.copyElements(ids, to.id)).toBe(1);
    expect(service.overview(from.id).elements).toHaveLength(1);
    expect(service.overview(to.id).elements[0]).toMatchObject({ name: 'Specification', kind: 'collection' });
    expect(service.overview(to.id).elements[0]?.id).not.toBe(ids[0]);
    db.dispose();
  });

  it('Given elements already in the target, when moved or copied there, then it is refused', async () => {
    const { service, db } = await setup();
    const w = service.create('p1', { ...blank, template: 'api-design' });
    const ids = service.overview(w.id).elements.map((e) => e.id);
    expect(code(() => service.moveElements(ids, w.id))).toBe('SAME_WORKSPACE');
    expect(code(() => service.copyElements(ids, w.id))).toBe('SAME_WORKSPACE');
    db.dispose();
  });

  it('Given a profile that is deleted, when its workspaces are looked up, then they are gone with it', async () => {
    const { service, db } = await setup();
    service.create('p1', blank);
    db.connection.prepare("DELETE FROM profile WHERE id = 'p1'").run();
    expect(db.connection.prepare('SELECT count(*) AS n FROM workspace').get()).toEqual({ n: 0 });
    db.dispose();
  });
});

describe('repositories', () => {
  it('Given a favourite workspace inserted directly, when read back, then the flag survives and an unpinned document can be updated', async () => {
    const { db } = await setup();
    const workspaces = new SqliteWorkspaceRepository(db.connection);
    const documents = new SqliteDocumentRepository(db.connection);
    const at = '2026-11-28T10:00:00.000Z';
    workspaces.insert({
      id: 'w',
      profileId: 'p1',
      name: 'W',
      description: '',
      template: 'blank',
      favourite: true,
      tags: [],
      defaultEnvironment: undefined,
      themeColor: undefined,
      createdAt: at,
      lastOpenedAt: at,
    });
    expect(workspaces.find('w')?.favourite).toBe(true);
    documents.insert({ id: 'd', workspaceId: 'w', title: 'T', body: 'B', pinned: false, createdAt: at });
    documents.update({ id: 'd', workspaceId: 'w', title: 'T2', body: 'B', pinned: false, createdAt: at });
    expect(documents.find('d')).toMatchObject({ title: 'T2', pinned: false });
    db.dispose();
  });
});
