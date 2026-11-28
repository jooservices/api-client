// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createWorkspacesApi,
  type Change,
  type DocumentView,
  type Outcome,
  type OverviewView,
  type WorkspaceView,
  type WorkspacesApi,
} from './api.js';
import { WorkspacesPane } from './workspaces-pane.js';

interface Element {
  id: string;
  workspaceId: string;
  kind: 'collection' | 'environment';
  name: string;
}

/** An in-memory stand-in for the main process with the rules the pane relies on. */
class Fake implements WorkspacesApi {
  public workspaces: WorkspaceView[] = [];
  public documents: DocumentView[] = [];
  public elementList: Element[] = [];
  public calls: string[] = [];
  private n = 0;

  public constructor() {
    this.add('Alpha', 'blank');
    this.add('Beta', 'api-testing');
  }

  private id(): string {
    this.n += 1;
    return `id${String(this.n)}`;
  }

  private add(name: string, template: WorkspaceView['template']): WorkspaceView {
    const at = `2026-11-28T10:00:0${String(this.n % 10)}.000Z`;
    const workspace: WorkspaceView = {
      id: this.id(),
      profileId: 'p',
      name,
      description: '',
      template,
      favourite: false,
      tags: [],
      createdAt: at,
      lastOpenedAt: at,
    };
    this.workspaces.push(workspace);
    this.documents.push({
      id: this.id(),
      workspaceId: workspace.id,
      title: 'README',
      body: `# ${name} readme`,
      pinned: true,
      createdAt: at,
    });
    if (template === 'api-testing') {
      this.elementList.push({ id: this.id(), workspaceId: workspace.id, kind: 'collection', name: 'Tests' });
      this.elementList.push({ id: this.id(), workspaceId: workspace.id, kind: 'environment', name: 'Local' });
    }
    return workspace;
  }

  protected find(id: string): WorkspaceView | undefined {
    return this.workspaces.find((w) => w.id === id);
  }

  private set(id: string, patch: Partial<WorkspaceView>): Outcome<WorkspaceView> {
    const current = this.find(id);
    if (current === undefined) return { ok: false, message: 'The workspace does not exist.' };
    const next = { ...current, ...patch };
    this.workspaces = this.workspaces.map((w) => (w.id === id ? next : w));
    return { ok: true, value: next };
  }

  public list(filter: string): Promise<{ recent: WorkspaceView[]; all: WorkspaceView[] }> {
    this.calls.push(`list:${filter}`);
    const matching = this.workspaces.filter((w) => w.name.toLowerCase().includes(filter.toLowerCase()));
    return Promise.resolve({
      recent: [...matching].sort((a, b) => b.lastOpenedAt.localeCompare(a.lastOpenedAt)),
      all: [...matching].sort((a, b) => a.name.localeCompare(b.name)),
    });
  }

  public create(input: {
    name: string;
    description: string;
    template: WorkspaceView['template'];
  }): Promise<Outcome<WorkspaceView>> {
    if (this.workspaces.some((w) => w.name.toLowerCase() === input.name.toLowerCase())) {
      return Promise.resolve({ ok: false, message: 'Another workspace already has that name.' });
    }
    const created = this.add(input.name, input.template);
    return Promise.resolve(this.set(created.id, { description: input.description }));
  }

  public change(id: string, change: Change): Promise<Outcome<WorkspaceView>> {
    this.calls.push(`change:${change.kind}`);
    if (change.kind === 'rename') {
      const taken = this.workspaces.some((w) => w.id !== id && w.name.toLowerCase() === change.name.toLowerCase());
      return Promise.resolve(
        taken
          ? { ok: false, message: 'Another workspace already has that name.' }
          : this.set(id, { name: change.name }),
      );
    }
    if (change.kind === 'description') return Promise.resolve(this.set(id, { description: change.description }));
    if (change.kind === 'favourite') return Promise.resolve(this.set(id, { favourite: change.favourite }));
    if (change.kind === 'tags')
      return Promise.resolve(this.set(id, { tags: change.tags.map((t) => t.trim()).filter((t) => t !== '') }));
    if (change.kind === 'settings') {
      return Promise.resolve(
        this.set(id, { defaultEnvironment: change.defaultEnvironment, themeColor: change.themeColor }),
      );
    }
    return Promise.resolve(this.set(id, { lastOpenedAt: '2026-11-28T11:00:00.000Z' }));
  }

  public duplicate(id: string): Promise<Outcome<WorkspaceView>> {
    const source = this.find(id);
    if (source === undefined) return Promise.resolve({ ok: false, message: 'The workspace does not exist.' });
    return Promise.resolve({ ok: true, value: this.add(`${source.name} copy`, source.template) });
  }

  public remove(id: string, confirmation: string): Promise<Outcome<object>> {
    const target = this.find(id);
    if (this.workspaces.length <= 1)
      return Promise.resolve({ ok: false, message: 'A profile keeps at least one workspace.' });
    if (target?.name !== confirmation)
      return Promise.resolve({ ok: false, message: 'Type the name of the workspace to delete it.' });
    this.workspaces = this.workspaces.filter((w) => w.id !== id);
    return Promise.resolve({ ok: true, value: {} });
  }

  public overview(id: string): Promise<Outcome<OverviewView>> {
    const workspace = this.find(id);
    if (workspace === undefined) return Promise.resolve({ ok: false, message: 'The workspace does not exist.' });
    const documents = this.documents.filter((d) => d.workspaceId === id);
    const elements = this.elementList
      .filter((e) => e.workspaceId === id)
      .map((e) => ({ ...e, createdAt: '2026-11-28T10:00:00.000Z' }));
    const counts: OverviewView['counts'] = {};
    for (const element of elements) counts[element.kind] = (counts[element.kind] ?? 0) + 1;
    return Promise.resolve({
      ok: true,
      value: {
        workspace,
        readme: documents.find((d) => d.pinned),
        documents,
        elements,
        counts,
        activity: [{ text: 'Created', at: '2026-11-28T10:00:00.000Z' }],
      },
    });
  }

  public document(action: Parameters<WorkspacesApi['document']>[0]): Promise<Outcome<DocumentView>> {
    if (action.action === 'create') {
      const created = {
        id: this.id(),
        workspaceId: action.workspaceId,
        title: action.title || 'Untitled',
        body: action.body,
        pinned: false,
        createdAt: '2026-11-28T10:00:00.000Z',
      };
      this.documents.push(created);
      return Promise.resolve({ ok: true, value: created });
    }
    const target = this.documents.find((d) => d.id === action.id);
    if (target === undefined) return Promise.resolve({ ok: false, message: 'The document does not exist.' });
    if (action.action === 'pin') {
      this.documents = this.documents.map((d) =>
        d.workspaceId === target.workspaceId ? { ...d, pinned: d.id === target.id } : d,
      );
    } else {
      this.documents = this.documents.map((d) =>
        d.id === target.id ? { ...d, title: action.title, body: action.body } : d,
      );
    }
    return Promise.resolve({ ok: true, value: target });
  }

  public elements(
    action: 'move' | 'copy',
    ids: readonly string[],
    toWorkspaceId: string,
  ): Promise<Outcome<{ count: number }>> {
    this.calls.push(`${action}:${String(ids.length)}->${toWorkspaceId}`);
    const picked = this.elementList.filter((e) => ids.includes(e.id));
    if (action === 'move')
      this.elementList = this.elementList.map((e) => (ids.includes(e.id) ? { ...e, workspaceId: toWorkspaceId } : e));
    else this.elementList.push(...picked.map((e) => ({ ...e, id: this.id(), workspaceId: toWorkspaceId })));
    return Promise.resolve({ ok: true, value: { count: picked.length } });
  }
}

const open = async (fake = new Fake()): Promise<Fake> => {
  render(<WorkspacesPane api={fake} />);
  await screen.findByRole('region', { name: 'Workspace details' });
  return fake;
};

const menu = (): HTMLElement => screen.getByRole('button', { name: 'Workspaces' });

afterEach(cleanup);

describe('workspaces menu', () => {
  it('Given the profile workspaces, when the menu opens, then recent and all workspaces are listed and the filter narrows both', async () => {
    await open();
    fireEvent.click(menu());
    const group = screen.getByRole('group', { name: 'Workspaces menu' });
    expect(within(within(group).getByRole('region', { name: 'Recent' })).getAllByRole('button')).toHaveLength(2);
    expect(
      within(within(group).getByRole('region', { name: 'All workspaces' }))
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Alpha', 'Beta']);
    fireEvent.change(screen.getByLabelText('Filter workspaces'), { target: { value: 'bet' } });
    await waitFor(() => {
      expect(within(within(group).getByRole('region', { name: 'All workspaces' })).getAllByRole('button')).toHaveLength(
        1,
      );
    });
  });

  it('Given the menu, when a workspace is chosen, then it opens and the menu closes; the menu toggles', async () => {
    await open();
    fireEvent.click(menu());
    fireEvent.click(
      within(screen.getByRole('region', { name: 'All workspaces' })).getByRole('button', { name: 'Alpha' }),
    );
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Alpha', level: 2 })).toBeTruthy();
    });
    expect(screen.queryByRole('group', { name: 'Workspaces menu' })).toBeNull();
    fireEvent.click(menu());
    fireEvent.click(menu());
    expect(screen.queryByRole('group', { name: 'Workspaces menu' })).toBeNull();
  });

  it('Given Create workspace, when name, description and template are given, then the workspace is created and opened', async () => {
    const fake = await open();
    fireEvent.click(menu());
    fireEvent.click(screen.getByRole('button', { name: 'Create workspace' }));
    const dialog = screen.getByRole('dialog', { name: 'Create workspace' });
    expect(
      within(dialog)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Blank', 'API testing', 'API design', 'Mock-first']);
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Gamma' } });
    fireEvent.change(within(dialog).getByLabelText('Description (optional)'), { target: { value: 'About gamma' } });
    fireEvent.change(within(dialog).getByLabelText('Template'), { target: { value: 'api-testing' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Gamma', level: 2 })).toBeTruthy();
    });
    expect(fake.workspaces.find((w) => w.name === 'Gamma')).toMatchObject({
      description: 'About gamma',
      template: 'api-testing',
    });
    expect(screen.queryByRole('dialog', { name: 'Create workspace' })).toBeNull();
  });

  it('Given a name that is taken, when creating, then the refusal is shown and the dialog stays; Cancel and Escape close it', async () => {
    await open();
    fireEvent.click(menu());
    fireEvent.click(screen.getByRole('button', { name: 'Create workspace' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'alpha' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect((await screen.findAllByRole('alert'))[0]?.textContent).toContain('already has that name');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(menu());
    fireEvent.click(screen.getByRole('button', { name: 'Create workspace' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('workspace details', () => {
  it('Given a workspace, when renamed, described, favourited and tagged, then each change is saved', async () => {
    const fake = await open();
    const details = screen.getByRole('region', { name: 'Workspace details' });
    fireEvent.change(within(details).getByLabelText('Workspace name'), { target: { value: 'Renamed' } });
    fireEvent.click(within(details).getByRole('button', { name: 'Rename' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Renamed', level: 2 })).toBeTruthy();
    });
    fireEvent.change(within(details).getByLabelText('Description'), { target: { value: 'Notes' } });
    fireEvent.click(within(details).getByRole('button', { name: 'Save description' }));
    fireEvent.click(within(details).getByRole('button', { name: 'Favourite' }));
    await waitFor(() => {
      expect(within(details).getByRole('button', { name: 'Favourite' }).getAttribute('aria-pressed')).toBe('true');
    });
    fireEvent.change(within(details).getByLabelText('Tags (comma separated)'), { target: { value: 'api, web' } });
    fireEvent.click(within(details).getByRole('button', { name: 'Save tags' }));
    await waitFor(() => {
      expect(fake.workspaces.find((w) => w.name === 'Renamed')).toMatchObject({
        description: 'Notes',
        favourite: true,
        tags: ['api', 'web'],
      });
    });
  });

  it('Given a name that another workspace has, when renamed, then the refusal is shown and the name stays', async () => {
    await open();
    const details = screen.getByRole('region', { name: 'Workspace details' });
    const before = screen.getByRole('heading', { level: 2 }).textContent;
    fireEvent.change(within(details).getByLabelText('Workspace name'), {
      target: { value: before === 'Alpha' ? 'Beta' : 'Alpha' },
    });
    fireEvent.click(within(details).getByRole('button', { name: 'Rename' }));
    expect((await screen.findByRole('alert')).textContent).toContain('already has that name');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(before);
  });

  it('Given a workspace, when duplicated, then the copy opens', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('copy');
    });
  });

  it('Given Delete, when the wrong name is typed, then it is refused; when the right name is typed, then the workspace is gone and another opens', async () => {
    const fake = await open();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete workspace' });
    fireEvent.change(within(dialog).getByLabelText('Workspace name'), { target: { value: 'nope' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete workspace' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Type the name');
    const name = screen.getAllByRole('heading', { level: 2 })[0]?.textContent;
    fireEvent.change(within(dialog).getByLabelText('Workspace name'), { target: { value: name } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete workspace' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Delete workspace' })).toBeNull();
    });
    expect(fake.workspaces).toHaveLength(1);
  });

  it('Given the only workspace, when deleting it, then the refusal is shown; Cancel and Escape close the dialog', async () => {
    const fake = new Fake();
    fake.workspaces = fake.workspaces.slice(0, 1);
    await open(fake);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete workspace' }));
    expect((await screen.findByRole('alert')).textContent).toContain('at least one workspace');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

class FailingOverview extends Fake {
  public override overview(id: string): Promise<Outcome<OverviewView>> {
    return this.find(id)?.name === 'Alpha'
      ? Promise.resolve({ ok: false, message: 'Alpha cannot be shown.' })
      : super.overview(id);
  }
}

class EmptyingRemove extends Fake {
  public override remove(): Promise<Outcome<object>> {
    this.workspaces = [];
    return Promise.resolve({ ok: true, value: {} });
  }
}

describe('failures and edge cases', () => {
  it('Given an overview that is refused, when a workspace is chosen, then the message is shown', async () => {
    await open(new FailingOverview());
    fireEvent.click(menu());
    fireEvent.click(
      within(screen.getByRole('region', { name: 'All workspaces' })).getByRole('button', { name: 'Alpha' }),
    );
    await waitFor(() => {
      expect(screen.getAllByRole('alert')[0]?.textContent).toContain('Alpha cannot be shown');
    });
  });

  it('Given a delete after which no workspace is left to show, when it succeeds, then the page is empty', async () => {
    await open(new EmptyingRemove());
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.change(screen.getByLabelText('Workspace name', { selector: 'dialog input, [role=dialog] input' }), {
      target: { value: 'x' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Delete workspace' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Workspace details' })).toBeNull();
    });
  });

  it('Given a favourite workspace, when the menu opens, then it is marked with a star', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Favourite' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Favourite' }).getAttribute('aria-pressed')).toBe('true');
    });
    fireEvent.click(menu());
    expect(
      within(screen.getByRole('region', { name: 'All workspaces' }))
        .getAllByRole('button')
        .some((b) => b.textContent.startsWith('★')),
    ).toBe(true);
  });

  it('Given several elements of one kind, when counted, then the kind is plural', async () => {
    const fake = new Fake();
    const beta = fake.workspaces[1];
    fake.elementList.push({ id: 'extra', workspaceId: beta?.id ?? '', kind: 'collection', name: 'More' });
    await open(fake);
    fireEvent.click(menu());
    fireEvent.click(
      within(screen.getByRole('region', { name: 'All workspaces' })).getByRole('button', { name: 'Beta' }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText('Element counts').textContent).toContain('2 collections, 1 environment');
    });
  });
});

describe('overview, documents, settings and elements', () => {
  it('Given a workspace, when its overview shows, then it has the description, the pinned readme rendered as Markdown, counts and activity', async () => {
    await open();
    const overview = screen.getByRole('region', { name: 'Workspace overview' });
    expect(
      within(overview).getByRole('article', { name: 'Pinned document' }).querySelector('h1')?.textContent,
    ).toContain('readme');
    expect(within(overview).getByLabelText('Element counts').textContent).toMatch(/No elements yet|collection/);
    expect(within(overview).getByRole('list', { name: 'Recent activity' }).textContent).toContain('Created');
  });

  it('Given a workspace without a pinned document, when shown, then there is no pinned article', async () => {
    const fake = new Fake();
    fake.documents = [];
    await open(fake);
    expect(screen.queryByRole('article', { name: 'Pinned document' })).toBeNull();
  });

  it('Given documents, when one is created, edited with a preview and pinned, then the pinned one becomes the readme', async () => {
    const fake = await open();
    const documents = screen.getByRole('region', { name: 'Documents' });
    fireEvent.change(within(documents).getByLabelText('New document title'), { target: { value: 'Notes' } });
    fireEvent.click(within(documents).getByRole('button', { name: 'Create document' }));
    fireEvent.click(await within(documents).findByRole('button', { name: 'Notes' }));
    const editor = await within(documents).findByRole('region', { name: 'Document Notes' });
    fireEvent.change(within(editor).getByLabelText('Document text (Markdown)'), {
      target: { value: '## Live **preview**' },
    });
    expect(within(editor).getByRole('region', { name: 'Preview' }).querySelector('strong')?.textContent).toBe(
      'preview',
    );
    fireEvent.change(within(editor).getByLabelText('Document title'), { target: { value: 'Notes 2' } });
    fireEvent.click(within(editor).getByRole('button', { name: 'Save document' }));
    fireEvent.click(within(editor).getByRole('button', { name: 'Pin' }));
    await waitFor(() => {
      expect(fake.documents.find((d) => d.title === 'Notes 2')?.pinned).toBe(true);
    });
    await waitFor(() => {
      expect(screen.getByRole('article', { name: 'Pinned document' }).querySelector('h2')?.textContent).toContain(
        'preview',
      );
    });
  });

  it('Given workspace settings, when the environment and colour are saved, then they are sent', async () => {
    const fake = await open();
    const settings = screen.getByRole('region', { name: 'Workspace settings' });
    fireEvent.change(within(settings).getByLabelText('Default environment'), { target: { value: 'Local' } });
    fireEvent.change(within(settings).getByLabelText('Theme colour'), { target: { value: '#aa0000' } });
    fireEvent.click(within(settings).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => {
      expect(fake.workspaces.some((w) => w.defaultEnvironment === 'Local' && w.themeColor === '#aa0000')).toBe(true);
    });
    fireEvent.change(within(settings).getByLabelText('Default environment'), { target: { value: '' } });
    fireEvent.click(within(settings).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => {
      expect(fake.workspaces.some((w) => w.defaultEnvironment === undefined && w.themeColor === '#aa0000')).toBe(true);
    });
  });

  it('Given elements, when some are selected and moved or copied to another workspace, then the target receives them', async () => {
    const fake = new Fake();
    await open(fake);
    fireEvent.click(menu());
    fireEvent.click(
      within(screen.getByRole('region', { name: 'All workspaces' })).getByRole('button', { name: 'Beta' }),
    );
    await screen.findByRole('list', { name: 'Elements' });
    const group = await screen.findByRole('group', { name: 'Move or copy elements' });
    expect(within(group).getByRole('button', { name: 'Move selected' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Tests/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Local/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Local/ }));
    fireEvent.click(within(group).getByRole('button', { name: 'Copy selected' }));
    await waitFor(() => {
      expect(fake.calls.some((c) => c.startsWith('copy:1->'))).toBe(true);
    });
    fireEvent.change(within(group).getByLabelText('Target workspace'), {
      target: { value: fake.workspaces[0]?.id ?? '' },
    });
    fireEvent.click(within(group).getByRole('button', { name: 'Move selected' }));
    await waitFor(() => {
      expect(fake.calls.some((c) => c.startsWith('move:1->'))).toBe(true);
    });
  });

  it('Given a workspace with elements but no other workspace, when shown, then there is no move or copy control', async () => {
    const fake = new Fake();
    fake.workspaces = fake.workspaces.slice(1);
    await open(fake);
    expect(screen.queryByRole('group', { name: 'Move or copy elements' })).toBeNull();
  });

  it('Given a profile without any workspace, when the pane loads, then it shows only the menu', async () => {
    const fake = new Fake();
    fake.workspaces = [];
    render(<WorkspacesPane api={fake} />);
    await waitFor(() => {
      expect(fake.calls).toContain('list:');
    });
    expect(screen.queryByRole('region', { name: 'Workspace details' })).toBeNull();
  });
});

describe('api over the bridge', () => {
  it('Given a bridge, when each call is made, then it uses its channel and turns refusals into messages', async () => {
    const seen: string[] = [];
    const invoke: Invoke = (channel) => {
      seen.push(channel);
      const workspace = {
        id: 'w',
        profileId: 'p',
        name: 'W',
        description: '',
        template: 'blank',
        favourite: false,
        tags: [],
        createdAt: 'a',
        lastOpenedAt: 'a',
      };
      const answers: Record<string, unknown> = {
        'workspaces.list': { recent: [workspace], all: [workspace] },
        'workspaces.create': { ok: true, value: workspace },
        'workspaces.change': { ok: false, code: 'NAME_TAKEN', message: 'Taken' },
        'workspaces.duplicate': { ok: true, value: workspace },
        'workspaces.delete': { ok: true, value: {} },
        'workspaces.overview': {
          ok: true,
          value: { workspace, documents: [], elements: [], counts: {}, activity: [] },
        },
        'workspaces.document': {
          ok: true,
          value: { id: 'd', workspaceId: 'w', title: 'T', body: '', pinned: false, createdAt: 'a' },
        },
        'workspaces.elements': { ok: true, value: { count: 1 } },
      };
      return Promise.resolve({ ok: true, value: answers[channel] });
    };
    const api = createWorkspacesApi(invoke);
    expect((await api.list('')).all).toHaveLength(1);
    expect((await api.create({ name: 'W', description: '', template: 'blank' })).ok).toBe(true);
    expect(await api.change('w', { kind: 'open' })).toEqual({ ok: false, message: 'Taken' });
    expect((await api.duplicate('w')).ok).toBe(true);
    expect((await api.remove('w', 'W')).ok).toBe(true);
    expect((await api.overview('w')).ok).toBe(true);
    expect((await api.document({ action: 'pin', id: 'd' })).ok).toBe(true);
    expect((await api.elements('move', ['e'], 'w')).ok).toBe(true);
    expect(seen).toHaveLength(8);
  });
});
