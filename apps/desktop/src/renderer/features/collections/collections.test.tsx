// @vitest-environment jsdom
import { formatDateTime } from '@api-client/i18n';
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createCollectionsApi,
  type CollectionChange,
  type CollectionsApi,
  type NodeView,
  type Outcome,
  type OverviewView,
} from './api.js';
import { CollectionPage } from './collection-page.js';
import { CollectionsTree } from './collections-tree.js';
import type { CurlSource } from './copy-as-curl.js';
import { useCollections } from './use-collections.js';

/** An in-memory stand-in for the main process with the rules the tree relies on. */
class Fake implements CollectionsApi {
  public nodes: NodeView[] = [];
  public calls: string[] = [];
  public refuse = '';
  public removed: NodeView[] = [];
  private n = 0;

  public seed(kind: NodeView['kind'], name: string, parentId?: string, method?: string): NodeView {
    const siblings = this.nodes.filter((node) => node.parentId === parentId);
    this.n += 1;
    const node: NodeView = {
      id: `n${String(this.n)}`,
      workspaceId: 'w',
      ...(parentId === undefined ? {} : { parentId }),
      kind,
      name,
      position: siblings.length,
      description: '',
      tags: [],
      status: 'draft',
      ...(kind === 'request' ? { method: method ?? 'GET', protocol: 'http' } : {}),
      createdAt: '2026-11-28T10:00:00.000Z',
      modifiedAt: '2026-11-28T10:00:00.000Z',
    };
    this.nodes.push(node);
    return node;
  }

  public tree(): Promise<readonly NodeView[]> {
    return Promise.resolve(this.nodes.map((node) => ({ ...node })));
  }

  public create(_workspaceId: string, name: string): Promise<Outcome<NodeView>> {
    this.calls.push(`create ${name}`);
    return Promise.resolve(
      this.refuse === '' ? { ok: true, value: this.seed('collection', name) } : { ok: false, message: this.refuse },
    );
  }

  public change(change: CollectionChange): Promise<Outcome<{ id: string }>> {
    this.calls.push(JSON.stringify(change));
    if (this.refuse !== '') return Promise.resolve({ ok: false, message: this.refuse });
    if (change.action === 'addFolder') return this.done(this.seed('folder', change.name, change.parentId).id);
    if (change.action === 'addRequest') {
      return this.done(this.seed('request', change.name, change.parentId, change.method).id);
    }
    if (change.action === 'delete')
      this.nodes = this.nodes.filter((node) => node.id !== change.id && node.parentId !== change.id);
    if (change.action === 'duplicate') return this.done(this.seed('collection', 'copy').id);
    if (change.action === 'move') this.edit(change.id, { parentId: change.parentId, position: change.index });
    this.editFields(change);
    return this.done('id' in change ? change.id : 'x');
  }

  /** The changes that only replace a field of a node. */
  private editFields(change: CollectionChange): void {
    if (change.action === 'rename') this.edit(change.id, { name: change.name });
    if (change.action === 'description') this.edit(change.id, { description: change.description });
    if (change.action === 'tags') this.edit(change.id, { tags: change.tags });
    if (change.action === 'status') this.edit(change.id, { status: change.status });
  }

  public copy(ids: readonly string[], targetParentId: string, asCopy: boolean): Promise<Outcome<{ ids: string[] }>> {
    this.calls.push(`copy ${ids.join(',')} -> ${targetParentId} ${asCopy ? 'as copy' : ''}`.trim());
    if (this.refuse !== '') return Promise.resolve({ ok: false, message: this.refuse });
    return Promise.resolve({
      ok: true,
      value: { ids: ids.map((id) => this.seed('request', `copy of ${id}`, targetParentId).id) },
    });
  }

  public remove(id: string): Promise<Outcome<{ token: string; id: string; name: string }>> {
    this.calls.push(`remove ${id}`);
    if (this.refuse !== '') return Promise.resolve({ ok: false, message: this.refuse });
    const node = this.nodes.find((candidate) => candidate.id === id);
    this.removed = this.nodes.filter((candidate) => candidate.id === id || candidate.parentId === id);
    this.nodes = this.nodes.filter((candidate) => candidate.id !== id && candidate.parentId !== id);
    return Promise.resolve({ ok: true, value: { token: `undo-${id}`, id, name: node?.name ?? id } });
  }

  public undo(token: string): Promise<Outcome<{ id: string }>> {
    this.calls.push(`undo ${token}`);
    if (this.refuse !== '') return Promise.resolve({ ok: false, message: this.refuse });
    this.nodes = [...this.nodes, ...this.removed];
    return Promise.resolve({ ok: true, value: { id: token } });
  }

  public overview(id: string): Promise<Outcome<OverviewView>> {
    const node = this.nodes.find((candidate) => candidate.id === id);
    if (node === undefined) return Promise.resolve({ ok: false, message: 'missing' });
    const below = this.nodes.filter((candidate) => candidate.parentId === id);
    return Promise.resolve({
      ok: true,
      value: {
        node,
        requestCount: below.filter((n) => n.kind === 'request').length,
        folderCount: below.filter((n) => n.kind === 'folder').length,
        recentRuns: [],
      },
    });
  }

  private done(id: string): Promise<Outcome<{ id: string }>> {
    return Promise.resolve({ ok: true, value: { id } });
  }

  private edit(id: string, fields: Partial<NodeView>): void {
    this.nodes = this.nodes.map((node) => (node.id === id ? { ...node, ...fields } : node));
  }
}

function Harness({
  api,
  workspaceId = 'w',
  onOpen,
  curlOf,
}: {
  api: CollectionsApi;
  workspaceId?: string | null;
  onOpen?: (n: NodeView) => void;
  curlOf?: CurlSource;
}) {
  const [state, actions] = useCollections(api, workspaceId ?? undefined);
  const page = state.overview;
  return (
    <>
      <CollectionsTree state={state} actions={actions} onOpenRequest={onOpen ?? (() => undefined)} curlOf={curlOf} />
      {page === undefined || page.node.kind === 'request' ? null : (
        <CollectionPage
          key={page.node.id}
          overview={page}
          onDescription={(text) => {
            void actions.setDescription(page.node.id, text);
          }}
          onTags={(tags) => {
            void actions.setTags(page.node.id, tags);
          }}
          onStatus={(status) => {
            void actions.setStatus(page.node.id, status);
          }}
          onAddRequest={() => {
            void actions.add(page.node.id, 'request');
          }}
        />
      )}
    </>
  );
}

const lastCall = (fake: Fake): unknown => JSON.parse(fake.calls[fake.calls.length - 1] ?? 'null');
const rowOf = (name: string): HTMLElement => {
  const row = screen.getAllByRole('treeitem').find((item) => within(item).queryByText(name) !== null);
  if (row === undefined) throw new Error(`No row ${name}`);
  return row;
};

/** c1 { f1 { r1 }, r2 }, c2. */
function populated(): Fake {
  const fake = new Fake();
  const c1 = fake.seed('collection', 'Orders');
  fake.seed('collection', 'Users');
  const f1 = fake.seed('folder', 'Admin', c1.id);
  fake.seed('request', 'List orders', f1.id, 'GET');
  fake.seed('request', 'Create order', c1.id, 'POST');
  return fake;
}

describe('collections api', () => {
  afterEach(cleanup);

  it('Given the main process, when the api is called, then each call goes to its channel and answers with an outcome', async () => {
    const seen: string[] = [];
    const node = {
      id: 'a',
      workspaceId: 'w',
      kind: 'collection',
      name: 'A',
      position: 0,
      description: '',
      tags: [],
      status: 'draft',
      createdAt: 't',
      modifiedAt: 't',
    };
    const invoke: Invoke = (channel) => {
      seen.push(channel);
      if (channel === 'collections.tree') return Promise.resolve({ ok: true, value: { nodes: [node] } });
      if (channel === 'collections.create') return Promise.resolve({ ok: true, value: { ok: true, value: node } });
      if (channel === 'collections.change')
        return Promise.resolve({ ok: true, value: { ok: false, code: 'NOT_FOUND', message: 'No.' } });
      return Promise.resolve({
        ok: true,
        value: { ok: true, value: { node, requestCount: 0, folderCount: 0, recentRuns: [] } },
      });
    };
    const api = createCollectionsApi(invoke);
    expect(await api.tree('w')).toHaveLength(1);
    expect(await api.create('w', 'A')).toMatchObject({ ok: true });
    expect(await api.change({ action: 'delete', id: 'a' })).toEqual({ ok: false, message: 'No.' });
    expect(await api.overview('a')).toMatchObject({ ok: true, value: { requestCount: 0 } });
    expect(seen).toEqual(['collections.tree', 'collections.create', 'collections.change', 'collections.overview']);
    const answers: Record<string, unknown> = {
      'requests.copy': { ok: true, value: { ids: ['b'] } },
      'requests.remove': { ok: true, value: { token: 't', id: 'a', name: 'A' } },
      'requests.undo': { ok: false, code: 'NOT_FOUND', message: 'Nothing to undo.' },
    };
    const more = createCollectionsApi((channel) => Promise.resolve({ ok: true, value: answers[channel] }));
    expect(await more.copy(['a'], 'p', false)).toEqual({ ok: true, value: { ids: ['b'] } });
    expect(await more.remove('a')).toMatchObject({ ok: true, value: { token: 't' } });
    expect(await more.undo('t')).toEqual({ ok: false, message: 'Nothing to undo.' });
  });
});

describe('collections tree', () => {
  afterEach(cleanup);

  it('Given no collections, when the tree is shown, then it says nothing is there yet', async () => {
    render(<Harness api={new Fake()} />);
    expect(await screen.findByText('Nothing here yet.')).toBeTruthy();
  });

  it('Given no workspace, when the tree is shown, then it stays empty and New collection and Sort do nothing', () => {
    const fake = new Fake();
    render(<Harness api={fake} workspaceId={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sort by name' }));
    expect(fake.calls).toEqual([]);
    expect(screen.getByText('Nothing here yet.')).toBeTruthy();
  });

  it('Given New collection, when it is chosen, then the collection is created with an inline name that can be typed and confirmed with Enter', async () => {
    const fake = new Fake();
    render(<Harness api={fake} />);
    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    const field = await screen.findByRole('textbox', { name: 'Name of New Collection' });
    expect(document.activeElement).toBe(field);
    fireEvent.change(field, { target: { value: 'Orders' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => {
      expect(rowOf('Orders')).toBeTruthy();
    });
    expect(screen.getByRole('region', { name: 'Collection Orders' })).toBeTruthy();
  });

  it('Given the inline name, when Escape is pressed, then the name is kept; when the field loses focus, then the name is saved', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.keyDown(await screen.findByText('Orders'), { key: 'F2' });
    const field = await screen.findByRole('textbox', { name: 'Name of Orders' });
    fireEvent.click(field);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: 'Name of Orders' })).toBeNull();
    fireEvent.keyDown(rowOf('Orders'), { key: 'F2' });
    const again = await screen.findByRole('textbox', { name: 'Name of Orders' });
    fireEvent.change(again, { target: { value: 'Sales' } });
    fireEvent.blur(again);
    await waitFor(() => {
      expect(screen.getByText('Sales')).toBeTruthy();
    });
  });

  it('Given a refused change, when it fails, then the message is shown as an alert', async () => {
    const fake = new Fake();
    fake.refuse = 'A name is required.';
    render(<Harness api={fake} />);
    fireEvent.click(screen.getByRole('button', { name: 'New collection' }));
    expect((await screen.findByRole('alert')).textContent).toBe('A name is required.');
  });

  it('Given a tree, when Expand all and Collapse all are used, then every level opens and closes', async () => {
    render(<Harness api={populated()} />);
    await screen.findByText('Orders');
    expect(screen.queryByText('Admin')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(await screen.findByText('List orders')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    await waitFor(() => {
      expect(screen.queryByText('Admin')).toBeNull();
    });
  });

  it('Given a collection, when its chevron or a double click is used, then it opens and closes; rows show levels and expansion', async () => {
    render(<Harness api={populated()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand Orders' }));
    expect(rowOf('Orders').getAttribute('aria-expanded')).toBe('true');
    expect(rowOf('Admin').getAttribute('aria-level')).toBe('2');
    fireEvent.doubleClick(rowOf('Admin'));
    expect(await screen.findByText('List orders')).toBeTruthy();
    fireEvent.doubleClick(rowOf('Users'));
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Orders' }));
    await waitFor(() => {
      expect(screen.queryByText('Admin')).toBeNull();
    });
  });

  it('Given requests, when the tree is shown, then each has its method badge and protocol icon and opens in the preview on click', async () => {
    const opened: string[] = [];
    render(<Harness api={populated()} onOpen={(node) => opened.push(node.name)} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    const row = await waitFor(() => rowOf('Create order'));
    expect(within(row).getByText('POST').getAttribute('data-method')).toBe('POST');
    expect(row.querySelector('[title="http"]')).not.toBeNull();
    fireEvent.click(row);
    expect(opened).toEqual(['Create order']);
    fireEvent.click(rowOf('Orders'));
    expect(opened).toEqual(['Create order']);
  });

  it('Given a row, when the context menu is opened, then it offers the delivered actions only and each one works', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.contextMenu(await screen.findByText('Orders'));
    const menu = screen.getByRole('menu', { name: 'Actions for Orders' });
    const labels = within(menu)
      .getAllByRole('menuitem')
      .map((item) => item.textContent);
    expect(labels).toEqual([
      'Add request',
      'Add folder',
      'Rename',
      'Copy',
      'Paste',
      'Paste as copy',
      'Duplicate',
      'Delete',
    ]);
    for (const hidden of [
      'Run',
      'Share',
      'Generate specification',
      'Create mock server',
      'View documentation',
      'Pin environment',
    ]) {
      expect(within(menu).queryByText(hidden)).toBeNull();
    }
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Add folder' }));
    expect((await screen.findByRole('textbox', { name: 'Name of New Folder' })).tagName).toBe('INPUT');
    expect(lastCall(fake)).toMatchObject({ action: 'addFolder', name: 'New Folder' });
  });

  it('Given the context menu, when Add request, Rename, Duplicate and Delete are chosen, then each runs its change', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    const choose = async (name: string, item: string): Promise<void> => {
      fireEvent.contextMenu(await waitFor(() => rowOf(name)));
      fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: item }));
    };
    await choose('Orders', 'Add request');
    expect(lastCall(fake)).toMatchObject({ action: 'addRequest', name: 'New Request' });
    await choose('Users', 'Duplicate');
    expect(lastCall(fake)).toMatchObject({ action: 'duplicate' });
    await choose('Users', 'Rename');
    expect(await screen.findByRole('textbox', { name: 'Name of Users' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Name of Users' }), { key: 'Escape' });
    await choose('Users', 'Delete');
    await waitFor(() => {
      expect(fake.calls.at(-1)).toMatch(/^remove /);
    });
  });

  it('Given a request row, when its context menu is opened, then it has no Add actions; the menu closes with Escape', async () => {
    render(<Harness api={populated()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand Orders' }));
    fireEvent.contextMenu(await waitFor(() => rowOf('Create order')));
    const menu = screen.getByRole('menu', { name: 'Actions for Create order' });
    expect(within(menu).queryByText('Add request')).toBeNull();
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('Given the keyboard, when the menu key and Shift+F10 are pressed, then the context menu opens', async () => {
    render(<Harness api={populated()} />);
    fireEvent.keyDown(await screen.findByText('Orders'), { key: 'ContextMenu' });
    expect(screen.getByRole('menu', { name: 'Actions for Orders' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    fireEvent.keyDown(rowOf('Users'), { key: 'F10', shiftKey: true });
    expect(screen.getByRole('menu', { name: 'Actions for Users' })).toBeTruthy();
  });

  it('Given arrow keys, when they are pressed, then the focus moves and levels open and close', async () => {
    render(<Harness api={populated()} />);
    const first = await screen.findByText('Orders');
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect(await screen.findByText('Admin')).toBeTruthy();
    fireEvent.keyDown(rowOf('Orders'), { key: 'ArrowDown' });
    await waitFor(() => {
      expect(rowOf('Admin').getAttribute('tabindex')).toBe('0');
    });
    fireEvent.keyDown(rowOf('Admin'), { key: 'ArrowUp' });
    await waitFor(() => {
      expect(rowOf('Orders').getAttribute('tabindex')).toBe('0');
    });
    fireEvent.keyDown(rowOf('Orders'), { key: 'ArrowLeft' });
    await waitFor(() => {
      expect(screen.queryByText('Admin')).toBeNull();
    });
    fireEvent.keyDown(rowOf('Users'), { key: 'ArrowLeft' });
    fireEvent.keyDown(rowOf('Users'), { key: 'ArrowRight' });
    fireEvent.keyDown(rowOf('Users'), { key: 'a' });
  });

  it('Given Enter and Delete, when they are pressed on rows, then the item is opened or deleted', async () => {
    const fake = populated();
    const opened: string[] = [];
    render(<Harness api={fake} onOpen={(node) => opened.push(node.name)} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand Orders' }));
    fireEvent.keyDown(await waitFor(() => rowOf('Create order')), { key: 'Enter' });
    expect(opened).toEqual(['Create order']);
    fireEvent.keyDown(rowOf('Orders'), { key: 'Enter' });
    expect(await screen.findByRole('region', { name: 'Collection Orders' })).toBeTruthy();
    fireEvent.keyDown(rowOf('Users'), { key: 'Delete' });
    await waitFor(() => {
      expect(fake.calls.at(-1)).toMatch(/^remove /);
    });
  });

  it('Given Alt with arrows, when pressed, then the node moves up, down, in and out, and an impossible move does nothing', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    const row = await waitFor(() => rowOf('Create order'));
    fireEvent.keyDown(row, { key: 'ArrowUp', altKey: true });
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'move', id: 'n5', parentId: 'n1', index: 0 });
    });
    fireEvent.keyDown(rowOf('Create order'), { key: 'ArrowDown', altKey: true });
    fireEvent.keyDown(rowOf('Create order'), { key: 'ArrowRight', altKey: true });
    const before = fake.calls.length;
    fireEvent.keyDown(rowOf('Orders'), { key: 'ArrowLeft', altKey: true });
    expect(fake.calls.length).toBe(before);
    fireEvent.keyDown(await waitFor(() => rowOf('List orders')), { key: 'ArrowLeft', altKey: true });
    await waitFor(() => {
      expect(lastCall(fake)).toMatchObject({ action: 'move', id: 'n4', parentId: 'n1' });
    });
  });

  it('Given drag and drop, when a request is dropped inside a folder, before a row and after a row, then each sends the move', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    const dragged = await waitFor(() => rowOf('Create order'));
    const data = { setData: () => undefined, effectAllowed: '' };
    const over = (name: string, clientY: number): void => {
      const target = rowOf(name);
      target.getBoundingClientRect = () => ({ top: 0, height: 100 }) as DOMRect;
      fireEvent.dragStart(dragged, { dataTransfer: data });
      fireEvent.dragOver(target);
      act(() => {
        target.dispatchEvent(new MouseEvent('drop', { bubbles: true, cancelable: true, clientY }));
      });
    };
    over('Admin', 50);
    await waitFor(() => {
      expect(lastCall(fake)).toMatchObject({ action: 'move', id: 'n5', parentId: 'n3' });
    });
    over('Users', 10);
    await waitFor(() => {
      expect(lastCall(fake)).toMatchObject({ action: 'move', id: 'n5' });
    });
    over('Users', 90);
    await waitFor(() => {
      expect(lastCall(fake)).toMatchObject({ action: 'move', id: 'n5' });
    });
    const calls = fake.calls.length;
    fireEvent.drop(rowOf('Users'), { clientY: 10 });
    expect(fake.calls.length).toBe(calls);
    fireEvent.dragStart(rowOf('Users'), { dataTransfer: data });
    fireEvent.drop(rowOf('Users'));
    expect(fake.calls.length).toBe(calls);
  });

  it('Given Sort, when sorting by name or method, then the selected container or the collections are sorted', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sort' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sort by name' }));
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'sort', workspaceId: 'w', by: 'name' });
    });
    fireEvent.click(rowOf('Orders'));
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sort by method' }));
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'sort', workspaceId: 'w', parentId: 'n1', by: 'method' });
    });
  });

  it('Given a deleted open collection, when it is deleted, then its page closes; deleting another keeps the page', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Orders'));
    expect(await screen.findByRole('region', { name: 'Collection Orders' })).toBeTruthy();
    fireEvent.keyDown(rowOf('Users'), { key: 'Delete' });
    await waitFor(() => {
      expect(screen.queryByText('Users')).toBeNull();
    });
    expect(screen.getByRole('region', { name: 'Collection Orders' })).toBeTruthy();
    fireEvent.keyDown(rowOf('Orders'), { key: 'Delete' });
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Collection Orders' })).toBeNull();
    });
  });
});

describe('collection page', () => {
  afterEach(cleanup);

  it('Given an empty collection, when it is opened, then it has the six tabs and offers Add a request', async () => {
    const fake = new Fake();
    fake.seed('collection', 'Empty');
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Empty'));
    const tabs = await screen.findByRole('tablist', { name: 'Collection tabs' });
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Overview', 'Authorization', 'Scripts', 'Variables', 'Runs', 'Settings']);
    fireEvent.click(screen.getByRole('button', { name: 'Add a request' }));
    await waitFor(() => {
      expect(lastCall(fake)).toMatchObject({ action: 'addRequest', name: 'New Request' });
    });
  });

  it('Given the tabs of later features, when they are chosen, then each shows its empty state and Overview comes back', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Orders'));
    for (const tab of ['Authorization', 'Scripts', 'Variables', 'Runs', 'Settings']) {
      fireEvent.click(await screen.findByRole('tab', { name: tab }));
      expect(screen.getByRole('tabpanel', { name: tab }).textContent.length).toBeGreaterThan(10);
    }
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByLabelText('Details')).toBeTruthy();
  });

  it('Given the Overview, when it is read, then it shows the details, tags, status, recent runs and the documentation action', async () => {
    render(<Harness api={populated()} />);
    fireEvent.click(await screen.findByText('Orders'));
    const details = await screen.findByLabelText('Details');
    expect(details.textContent).toContain(formatDateTime('2026-11-28T10:00:00.000Z', 'en-US'));
    expect(details.textContent).toContain('n1');
    expect(screen.getByRole('group', { name: 'Tags' }).textContent).toContain('No tags');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'Status' }).value).toBe('draft');
    expect(screen.getByText('No runs yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View complete documentation' }).hasAttribute('disabled')).toBe(true);
    expect(screen.queryByRole('button', { name: 'Add a request' })).toBeNull();
  });

  it('Given the description, when it is edited and left, then it is saved once; unchanged text saves nothing', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Orders'));
    const field = await screen.findByRole('textbox', { name: 'Description' });
    fireEvent.blur(field);
    const before = fake.calls.length;
    fireEvent.change(field, { target: { value: 'About orders' } });
    fireEvent.blur(field);
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'description', id: 'n1', description: 'About orders' });
    });
    expect(fake.calls.length).toBe(before + 1);
  });

  it('Given a folder, when it is opened, then it has the Overview, Authorization and Scripts tabs only', async () => {
    render(<Harness api={populated()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand Orders' }));
    fireEvent.click(await waitFor(() => rowOf('Admin')));
    const tabs = await screen.findByRole('tablist', { name: 'Collection tabs' });
    expect(
      within(tabs)
        .getAllByRole('tab')
        .map((tab) => tab.textContent),
    ).toEqual(['Overview', 'Authorization', 'Scripts']);
    expect(screen.getByRole('region', { name: 'Folder Admin' })).toBeTruthy();
  });

  it('Given a refused overview, when a node cannot be read, then the message is shown', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    await screen.findByText('Orders');
    fake.nodes = [];
    await act(async () => {
      fireEvent.click(rowOf('Orders'));
      await Promise.resolve();
    });
    expect((await screen.findByRole('alert')).textContent).toBe('missing');
  });

  it('Given a workspace change, when the workspace becomes another, then the tree and the page are reloaded', async () => {
    const fake = populated();
    const { rerender } = render(<Harness api={fake} workspaceId="w" />);
    fireEvent.click(await screen.findByText('Orders'));
    await screen.findByRole('region', { name: 'Collection Orders' });
    rerender(<Harness api={new Fake()} workspaceId="other" />);
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Collection Orders' })).toBeNull();
    });
  });
});

describe('large trees', () => {
  afterEach(cleanup);

  it('Given a collection of 1,000 requests, when it is expanded, then it renders only the rows in view (the 100 ms budget is measured in the e2e test)', async () => {
    const fake = new Fake();
    const big = fake.seed('collection', 'Big');
    for (let i = 0; i < 1000; i += 1) fake.seed('request', `Request ${String(i)}`, big.id, 'GET');
    render(<Harness api={fake} />);
    await screen.findByText('Big');
    fireEvent.click(screen.getByRole('button', { name: 'Expand Big' }));
    expect(screen.getByText('Request 0')).toBeTruthy();
    expect(screen.getAllByRole('treeitem').length).toBeLessThan(40);
  });
});

describe('refusals and page content', () => {
  afterEach(cleanup);

  it('Given refused renames and deletes, when they fail, then the message is shown and the tree is unchanged', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    const row = await waitFor(() => rowOf('Users'));
    fake.refuse = 'Not allowed.';
    fireEvent.keyDown(row, { key: 'F2' });
    const field = await screen.findByRole('textbox', { name: 'Name of Users' });
    fireEvent.change(field, { target: { value: 'Other' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect((await screen.findByRole('alert')).textContent).toBe('Not allowed.');
    fireEvent.keyDown(rowOf('Users'), { key: 'Delete' });
    await waitFor(() => {
      expect(fake.calls.at(-1)).toMatch(/^remove /);
    });
    expect(screen.getByText('Users')).toBeTruthy();
  });

  it('Given a collection with tags and runs, when its Overview is shown, then they are listed', () => {
    const overview: OverviewView = {
      node: {
        id: 'c',
        workspaceId: 'w',
        kind: 'collection',
        name: 'Tagged',
        position: 0,
        description: 'D',
        tags: ['api', 'v2'],
        status: 'stable',
        createdAt: '2026-11-28T10:00:00.000Z',
        modifiedAt: '2026-11-28T11:00:00.000Z',
      },
      requestCount: 3,
      folderCount: 1,
      recentRuns: ['run 1', 'run 2'],
    };
    render(
      <CollectionPage
        overview={overview}
        onDescription={() => undefined}
        onTags={() => undefined}
        onStatus={() => undefined}
        onAddRequest={() => undefined}
      />,
    );
    const group = screen.getByRole('group', { name: 'Tags' });
    expect(within(group).getByText('api')).toBeTruthy();
    expect(within(group).getByText('v2')).toBeTruthy();
    expect(screen.getByLabelText('Details').textContent).toContain(formatDateTime('2026-11-28T11:00:00.000Z', 'en-US'));
    expect(screen.getByText('run 1, run 2')).toBeTruthy();
  });

  it('Given a drop on the middle of a request row, when it is dropped, then it lands before or after it, never inside', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    const dragged = await waitFor(() => rowOf('Create order'));
    const target = rowOf('List orders');
    target.getBoundingClientRect = () => ({ top: 0, height: 100 }) as DOMRect;
    fireEvent.dragStart(dragged, { dataTransfer: { setData: () => undefined, effectAllowed: '' } });
    act(() => {
      target.dispatchEvent(new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: 60 }));
    });
    await waitFor(() => {
      expect(lastCall(fake)).toMatchObject({ action: 'move', id: 'n5', parentId: 'n3' });
    });
  });
});

describe('tags and status', () => {
  afterEach(cleanup);

  const tagCalls = (fake: Fake): unknown[] =>
    fake.calls.map((call) => JSON.parse(call) as { action?: string }).filter((call) => call.action === 'tags');

  it('Given a collection, when a tag is typed and Enter or a comma is pressed, then the tag is added; an empty field adds nothing', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Orders'));
    const field = await screen.findByRole('textbox', { name: 'Add tag' });
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.keyDown(field, { key: 'a' });
    expect(tagCalls(fake)).toEqual([]);
    fireEvent.change(field, { target: { value: ' payments ' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'tags', id: 'n1', tags: ['payments'] });
    });
    fireEvent.change(await screen.findByRole('textbox', { name: 'Add tag' }), { target: { value: 'ops' } });
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Add tag' }), { key: ',' });
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'tags', id: 'n1', tags: ['payments', 'ops'] });
    });
  });

  it('Given a typed tag, when the field is left, then the tag is added', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Orders'));
    const field = await screen.findByRole('textbox', { name: 'Add tag' });
    fireEvent.change(field, { target: { value: 'beta' } });
    fireEvent.blur(field);
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'tags', id: 'n1', tags: ['beta'] });
    });
  });

  it('Given a collection with tags, when a remove button is clicked, then that tag is removed and the others stay', async () => {
    const fake = populated();
    fake.nodes = fake.nodes.map((n) => (n.id === 'n1' ? { ...n, tags: ['a', 'b'] } : n));
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Orders'));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove tag a' }));
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'tags', id: 'n1', tags: ['b'] });
    });
  });

  it('Given the status list, when another status is chosen, then it is saved and shown in the sidebar row', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByText('Orders'));
    fireEvent.change(await screen.findByRole('combobox', { name: 'Status' }), { target: { value: 'in-review' } });
    await waitFor(() => {
      expect(lastCall(fake)).toEqual({ action: 'status', id: 'n1', status: 'in-review' });
    });
    await waitFor(() => {
      expect(within(rowOf('Orders')).getByText('In review')).toBeTruthy();
    });
    expect(within(rowOf('Users')).getByText('Draft')).toBeTruthy();
  });

  it('Given a folder, when its page is shown, then it has no tags or status to edit', async () => {
    render(<Harness api={populated()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    fireEvent.click(await waitFor(() => rowOf('Admin')));
    await screen.findByRole('region', { name: 'Folder Admin' });
    expect(screen.queryByRole('group', { name: 'Tags' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Status' })).toBeNull();
    expect(within(rowOf('Admin')).queryByText('Draft')).toBeNull();
  });

  it('Given tagged collections, when a tag is pressed in the filter, then only the collections with it stay with their children', async () => {
    const fake = populated();
    fake.nodes = fake.nodes.map((n) =>
      n.id === 'n1' ? { ...n, tags: ['Payments'] } : n.id === 'n2' ? { ...n, tags: ['ops'] } : n,
    );
    render(<Harness api={fake} />);
    const filter = await screen.findByRole('group', { name: 'Filter by tag' });
    expect(
      within(filter)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['ops', 'Payments']);
    fireEvent.click(within(filter).getByRole('button', { name: 'Payments' }));
    await waitFor(() => {
      expect(screen.getAllByRole('treeitem')).toHaveLength(1);
    });
    expect(within(rowOf('Orders')).getByText('Payments')).toBeTruthy();
    expect(within(filter).getByRole('button', { name: 'Payments' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(filter).getByRole('button', { name: 'ops' }));
    await waitFor(() => {
      expect(screen.queryAllByRole('treeitem')).toHaveLength(0);
    });
    fireEvent.click(within(filter).getByRole('button', { name: 'Payments' }));
    await waitFor(() => {
      expect(screen.getAllByRole('treeitem')).toHaveLength(1);
    });
    fireEvent.click(within(filter).getByRole('button', { name: 'Clear filter' }));
    await waitFor(() => {
      expect(screen.getAllByRole('treeitem')).toHaveLength(2);
    });
  });

  it('Given no tags anywhere, when the sidebar is shown, then there is no filter', async () => {
    render(<Harness api={populated()} />);
    await screen.findByText('Orders');
    expect(screen.queryByRole('group', { name: 'Filter by tag' })).toBeNull();
  });
});

describe('copy, paste, undo and reveal', () => {
  afterEach(cleanup);

  it('Given Copy and Paste, when a container is chosen, then the clipboard is pasted into it as is or as a copy', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    fireEvent.contextMenu(await waitFor(() => rowOf('Create order')));
    const request = screen.getByRole('menu', { name: 'Actions for Create order' });
    expect(within(request).queryByRole('menuitem', { name: 'Paste' })).toBeNull();
    fireEvent.click(within(request).getByRole('menuitem', { name: 'Copy' }));
    fireEvent.contextMenu(rowOf('Users'));
    const menu = screen.getByRole('menu', { name: 'Actions for Users' });
    expect(within(menu).getByRole('menuitem', { name: 'Paste' })).toBeTruthy();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Paste' }));
    await waitFor(() => {
      expect(fake.calls).toContain('copy n5 -> n2');
    });
    fireEvent.contextMenu(rowOf('Users'));
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'Actions for Users' })).getByRole('menuitem', { name: 'Paste as copy' }),
    );
    await waitFor(() => {
      expect(fake.calls).toContain('copy n5 -> n2 as copy');
    });
  });

  it('Given the keyboard, when Ctrl+C and Ctrl+V are pressed on rows, then the clipboard is copied and pasted; an empty clipboard pastes nothing', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    const request = await waitFor(() => rowOf('Create order'));
    fireEvent.keyDown(rowOf('Users'), { key: 'v', ctrlKey: true });
    expect(fake.calls.some((call) => call.startsWith('copy'))).toBe(false);
    fireEvent.keyDown(request, { key: 'c', metaKey: true });
    fireEvent.keyDown(rowOf('Users'), { key: 'v', ctrlKey: true });
    await waitFor(() => {
      expect(fake.calls).toContain('copy n5 -> n2');
    });
    fireEvent.keyDown(request, { key: 'v', ctrlKey: true });
    await waitFor(() => {
      expect(fake.calls).toContain('copy n5 -> n1');
    });
    fireEvent.keyDown(request, { key: 'x', ctrlKey: true });
  });

  it('Given a pasted item that the main process refuses, when pasting, then the message is shown', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    fireEvent.keyDown(await waitFor(() => rowOf('Create order')), { key: 'c', ctrlKey: true });
    fake.refuse = 'The target cannot hold this item.';
    fireEvent.keyDown(rowOf('Users'), { key: 'v', ctrlKey: true });
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('Given Ctrl or Cmd with a drag, when an item is dropped on a container, then it is copied there; a refusal is shown', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand all' }));
    const dragged = await waitFor(() => rowOf('Create order'));
    const data = { setData: () => undefined, effectAllowed: '' };
    const dropOn = (name: string, modifier: Partial<MouseEventInit>): void => {
      const target = rowOf(name);
      target.getBoundingClientRect = () => ({ top: 0, height: 100 }) as DOMRect;
      fireEvent.dragStart(dragged, { dataTransfer: data });
      act(() => {
        target.dispatchEvent(new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: 50, ...modifier }));
      });
    };
    dropOn('Admin', { ctrlKey: true });
    await waitFor(() => {
      expect(fake.calls).toContain('copy n5 -> n3');
    });
    dropOn('Admin', { metaKey: true });
    await waitFor(() => {
      expect(fake.calls.filter((call) => call === 'copy n5 -> n3')).toHaveLength(2);
    });
    fake.refuse = 'No.';
    dropOn('Admin', { ctrlKey: true });
    expect(await screen.findByRole('alert')).toBeTruthy();
    const before = fake.calls.length;
    const collectionRow = rowOf('Users');
    collectionRow.getBoundingClientRect = () => ({ top: 0, height: 100 }) as DOMRect;
    fireEvent.dragStart(dragged, { dataTransfer: data });
    act(() => {
      collectionRow.dispatchEvent(
        new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: 5, ctrlKey: true }),
      );
    });
    expect(fake.calls.length).toBe(before);
  });

  it('Given a delete, when Undo is chosen, then the item returns; a refused undo shows the message', async () => {
    const fake = populated();
    render(<Harness api={fake} />);
    fireEvent.contextMenu(await screen.findByText('Users'));
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'Actions for Users' })).getByRole('menuitem', { name: 'Delete' }),
    );
    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('Deleted "Users"');
    await waitFor(() => {
      expect(screen.queryByText('Users')).toBeNull();
    });
    fireEvent.click(within(status).getByRole('button', { name: 'Undo' }));
    expect(await screen.findByText('Users')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.contextMenu(screen.getByText('Users'));
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'Actions for Users' })).getByRole('menuitem', { name: 'Delete' }),
    );
    fake.refuse = 'Gone.';
    fireEvent.click(within(await screen.findByRole('status')).getByRole('button', { name: 'Undo' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('Given a delete, when 8 seconds pass without Undo, then the note goes away and the item stays deleted', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = populated();
      render(<Harness api={fake} />);
      fireEvent.contextMenu(await screen.findByText('Users'));
      fireEvent.click(
        within(screen.getByRole('menu', { name: 'Actions for Users' })).getByRole('menuitem', { name: 'Delete' }),
      );
      expect((await screen.findByRole('status')).textContent).toContain('Deleted "Users"');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(7000);
      });
      expect(screen.queryByRole('status')).not.toBeNull();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1500);
      });
      expect(screen.queryByRole('status')).toBeNull();
      expect(screen.queryByText('Users')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('Given a refused delete, when deleting, then no undo is offered', async () => {
    const fake = populated();
    fake.refuse = 'Nope.';
    render(<Harness api={fake} />);
    fireEvent.contextMenu(await screen.findByText('Users'));
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'Actions for Users' })).getByRole('menuitem', { name: 'Delete' }),
    );
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });
});

describe('save helpers of the tree hook', () => {
  afterEach(cleanup);

  function Probe({ api, workspaceId = 'w' }: { api: CollectionsApi; workspaceId?: string | null }) {
    const [state, actions] = useCollections(api, workspaceId ?? undefined);
    return (
      <>
        <span data-testid="selected">{state.selectedId ?? 'none'}</span>
        <span data-testid="expanded">{[...state.expanded].join(',')}</span>
        <span data-testid="count">{state.nodes.length}</span>
        <button type="button" onClick={() => void actions.reveal('n4')}>
          reveal
        </button>
        <button
          type="button"
          onClick={() =>
            void actions.createContainer(undefined, 'Brand new').then((id) => {
              document.title = String(id);
            })
          }
        >
          create collection
        </button>
        <button
          type="button"
          onClick={() =>
            void actions.createContainer('n1', 'Sub').then((id) => {
              document.title = String(id);
            })
          }
        >
          create folder
        </button>
      </>
    );
  }

  it('Given a deep request, when it is revealed, then every level above it opens and it is selected', async () => {
    const fake = populated();
    render(<Probe api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'reveal' }));
    await waitFor(() => {
      expect(screen.getByTestId('selected').textContent).toBe('n4');
    });
    expect(screen.getByTestId('expanded').textContent.split(',').sort()).toEqual(['n1', 'n3']);
  });

  it('Given the save dialog, when a collection or a folder is created, then its id is answered; a refusal answers nothing', async () => {
    const fake = populated();
    render(<Probe api={fake} />);
    fireEvent.click(await screen.findByRole('button', { name: 'create collection' }));
    await waitFor(() => {
      expect(document.title).toBe('n6');
    });
    fireEvent.click(screen.getByRole('button', { name: 'create folder' }));
    await waitFor(() => {
      expect(document.title).toBe('n7');
    });
    fake.refuse = 'No.';
    fireEvent.click(screen.getByRole('button', { name: 'create folder' }));
    await waitFor(() => {
      expect(document.title).toBe('undefined');
    });
  });

  it('Given no workspace, when a collection is created or a node revealed, then nothing happens', async () => {
    const fake = populated();
    render(<Probe api={fake} workspaceId={null} />);
    fireEvent.click(await screen.findByRole('button', { name: 'create collection' }));
    fireEvent.click(screen.getByRole('button', { name: 'reveal' }));
    await waitFor(() => {
      expect(document.title).toBe('undefined');
    });
    expect(screen.getByTestId('count').textContent).toBe('0');
  });
});

describe('Copy as cURL', () => {
  afterEach(cleanup);

  const clipboard = (writeText: (text: string) => Promise<void>): void => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  };

  const chooseCopy = async (): Promise<void> => {
    fireEvent.click(await screen.findByRole('button', { name: 'Expand Orders' }));
    fireEvent.contextMenu(await waitFor(() => rowOf('Create order')));
    fireEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Copy as cURL' }));
  };

  it('Given a request row, when Copy as cURL is chosen, then the command goes to the clipboard and the person is told', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clipboard(writeText);
    const seen: string[] = [];
    const curlOf: CurlSource = (node) => {
      seen.push(node.name);
      return Promise.resolve({ ok: true, value: "curl 'https://a.test'" });
    };
    render(<Harness api={populated()} curlOf={curlOf} />);
    await chooseCopy();
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Copied "Create order" as a cURL command.');
    });
    expect(seen).toEqual(['Create order']);
    expect(writeText).toHaveBeenCalledWith("curl 'https://a.test'");
  });

  it('Given a container row or no source, when the menu is opened, then Copy as cURL is not offered', async () => {
    const curlOf: CurlSource = () => Promise.resolve({ ok: true, value: 'curl x' });
    const { unmount } = render(<Harness api={populated()} curlOf={curlOf} />);
    fireEvent.contextMenu(await screen.findByText('Orders'));
    expect(within(screen.getByRole('menu')).queryByRole('menuitem', { name: 'Copy as cURL' })).toBeNull();
    unmount();
    render(<Harness api={populated()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Expand Orders' }));
    fireEvent.contextMenu(await waitFor(() => rowOf('Create order')));
    expect(within(screen.getByRole('menu')).queryByRole('menuitem', { name: 'Copy as cURL' })).toBeNull();
  });

  it('Given a request that cannot be a command, when Copy as cURL is chosen, then the reason is shown and nothing is copied', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    clipboard(writeText);
    render(<Harness api={populated()} curlOf={() => Promise.resolve({ ok: false, message: 'Nothing saved.' })} />);
    await chooseCopy();
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(
        'Could not copy "Create order" as a cURL command: Nothing saved.',
      );
    });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('Given a clipboard that refuses, when Copy as cURL is chosen, then the reason is shown', async () => {
    clipboard(() => Promise.reject(new Error('Blocked.')));
    render(<Harness api={populated()} curlOf={() => Promise.resolve({ ok: true, value: 'curl x' })} />);
    await chooseCopy();
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe('Could not copy "Create order" as a cURL command: Blocked.');
    });
  });
});
