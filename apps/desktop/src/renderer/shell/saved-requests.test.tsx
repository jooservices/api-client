// @vitest-environment jsdom
import { newHttpRequest, serializeRequest, withMethod, withName, withUrl } from '@api-client/requests';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NodeView, Outcome } from '../features/collections/api.js';
import type { SavedApi, SavedContent } from '../features/request/saved-api.js';
import { defaultShortcuts } from './use-shortcuts.js';
import { MainWindow } from './main-window.js';
import type { SaveSupport } from './use-saved-requests.js';
import { setField, fieldValue } from '../test-support/fields.js';

afterEach(cleanup);

const node = (fields: Partial<NodeView> & { id: string; name: string; kind: NodeView['kind'] }): NodeView => ({
  workspaceId: 'w',
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
  ...fields,
});

const REQUEST = node({
  id: 'r1',
  name: 'List orders',
  kind: 'request',
  parentId: 'f1',
  method: 'GET',
  protocol: 'http',
});

const TREE: readonly NodeView[] = [
  node({ id: 'c1', name: 'Orders', kind: 'collection' }),
  node({ id: 'f1', name: 'Public', kind: 'folder', parentId: 'c1' }),
  REQUEST,
];

interface Fake extends SaveSupport {
  readonly calls: string[];
  readonly saved: Record<string, string>;
  failWith: string;
}

function fake(nodes: readonly NodeView[] = TREE, stored: Record<string, SavedContent> = {}): Fake {
  const calls: string[] = [];
  const saved: Record<string, string> = {};
  let n = 0;
  const result = <T,>(value: T): Promise<Outcome<T>> =>
    Promise.resolve(f.failWith === '' ? { ok: true, value } : { ok: false, message: f.failWith });
  const api: SavedApi = {
    read: (id) => {
      calls.push(`read ${id}`);
      const found = stored[id];
      return found === undefined ? Promise.resolve({ ok: false, message: 'missing' }) : result(found);
    },
    save: (input) => {
      calls.push(`save ${input.parentId} ${input.name} ${input.description}`);
      n += 1;
      saved[`new${String(n)}`] = input.content;
      return result(
        node({
          id: `new${String(n)}`,
          name: input.name,
          kind: 'request',
          parentId: input.parentId,
          method: input.method,
        }),
      );
    },
    update: (id, input) => {
      calls.push(`update ${id} ${input.name} ${input.method}`);
      saved[id] = input.content;
      return result(
        node({ id, name: input.name, kind: 'request', method: input.method, modifiedAt: '2026-11-29T10:00:00.000Z' }),
      );
    },
  };
  const f: Fake = {
    api,
    nodes,
    calls,
    saved,
    failWith: '',
    onSaved: (id) => {
      calls.push(`onSaved ${id}`);
      return Promise.resolve();
    },
    createContainer: (parentId, name) => {
      calls.push(`createContainer ${String(parentId)} ${name}`);
      if (f.failWith !== '') return Promise.resolve(undefined);
      return Promise.resolve(parentId === undefined ? 'c-new' : 'f-new');
    },
    onDescription: (id, text) => {
      calls.push(`description ${id} ${text}`);
      return Promise.resolve();
    },
  };
  return f;
}

const type = (text: string): void => {
  setField(screen.getByRole('textbox', { name: 'Request URL' }), text);
};

const renderOpener = (support: SaveSupport, elementId = 'r1', title = 'List orders', method = 'GET'): void => {
  render(
    <MainWindow
      banner={null}
      saving={support}
      collections={(openRequest) => (
        <button
          type="button"
          onClick={() => {
            openRequest({ elementId, title, method });
          }}
        >
          open {elementId}
        </button>
      )}
    />,
  );
};

const choosePlace = async (path: string): Promise<void> => {
  fireEvent.click(await screen.findByRole('radio', { name: path }));
};

describe('saving a new request', () => {
  it('Given an unsaved request, when Ctrl+S is pressed, then the dialog asks for name, description and a place and Save stays off until both are given', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} />);
    type('https://example.com');
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    expect(within(dialog).getByRole('textbox', { name: 'Request name' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'New collection' })).toBeTruthy();
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(true);
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'New folder' }).disabled).toBe(true);
    await choosePlace('Orders / Public');
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(false);
  });

  it('Given the dialog, when a name and a place are chosen and Save is pressed, then the request is saved there and the tab shows the breadcrumb', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} shortcuts={defaultShortcuts(true)} />);
    type('https://example.com/orders');
    fireEvent.keyDown(window, { key: 's', metaKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Request name' }), { target: { value: ' Get all ' } });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Description' }), { target: { value: 'About' } });
    await choosePlace('Orders / Public');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(f.calls).toContain('save f1 Get all About');
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Save request' })).toBeNull();
    });
    expect(f.calls).toContain('onSaved new1');
    expect(JSON.parse(f.saved['new1'] ?? '{}')).toMatchObject({
      version: 1,
      request: { name: 'Get all', url: 'https://example.com/orders', saved: true },
    });
    expect(screen.getByRole('tab', { name: /Get all/ })).toBeTruthy();
  });

  it('Given the dialog, when New collection and New folder are used, then they create the container and select it', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'New collection' }));
    await waitFor(() => {
      expect(f.calls).toContain('createContainer undefined New Collection');
    });
    await choosePlace('Orders');
    fireEvent.click(within(dialog).getByRole('button', { name: 'New folder' }));
    await waitFor(() => {
      expect(f.calls).toContain('createContainer c1 New Folder');
    });
  });

  it('Given the search box of the dialog, when a text is typed, then only matching places are listed and none says so', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Search places' }), { target: { value: 'pub' } });
    expect(within(dialog).getAllByRole('radio')).toHaveLength(1);
    fireEvent.change(within(dialog).getByRole('searchbox', { name: 'Search places' }), { target: { value: 'zzz' } });
    expect(within(dialog).queryAllByRole('radio')).toHaveLength(0);
    expect(within(dialog).getByText('No matching collection or folder.')).toBeTruthy();
  });

  it('Given a refused save, when Save is pressed, then the message is shown and the dialog stays; Cancel and Escape close it', async () => {
    const f = fake();
    f.failWith = 'The target cannot hold a request.';
    render(<MainWindow banner={null} saving={f} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    await choosePlace('Orders');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toContain('cannot hold');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog', { name: 'Save request' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    fireEvent.keyDown(await screen.findByRole('dialog', { name: 'Save request' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Save request' })).toBeNull();
  });
});

describe('opening and saving a saved request', () => {
  const stored = (): Record<string, SavedContent> => ({
    r1: {
      node: REQUEST,
      content: serializeRequest(
        withUrl(withName(withMethod(newHttpRequest(), 'GET'), 'List orders'), 'https://x.test/orders'),
      ),
      createdBy: 'Ann',
    },
  });

  const open = async (f: Fake): Promise<void> => {
    renderOpener(f, 'r1', 'List orders', 'GET');
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await waitFor(() => {
      expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https://x.test/orders');
    });
  };

  it('Given a saved request, when its tab opens, then the saved content loads without an unsaved mark and the path and information show', async () => {
    const f = fake(TREE, stored());
    await open(f);
    expect(screen.queryByLabelText('Unsaved changes')).toBeNull();
    expect(within(screen.getByRole('navigation', { name: 'Request path' })).getByText(/Orders/)).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Request path' }).textContent).toBe('Orders / Public / List orders');
    fireEvent.click(screen.getByText('Info'));
    expect(screen.getByText('r1')).toBeTruthy();
    expect(screen.getByText('Ann')).toBeTruthy();
  });

  it('Given a saved request whose tab was closed, when it is opened again, then its saved content is read again', async () => {
    const f = fake(TREE, stored());
    await open(f);
    fireEvent.click(screen.getByRole('button', { name: 'Close List orders' }));
    await waitFor(() => {
      expect(screen.queryByRole('tab', { name: /List orders/ })).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await waitFor(() => {
      expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('https://x.test/orders');
    });
    expect(f.calls.filter((call) => call === 'read r1')).toHaveLength(2);
  });

  it('Given an edit, when Ctrl+S is pressed, then the request is updated in place with no dialog and the unsaved mark goes', async () => {
    const f = fake(TREE, stored());
    await open(f);
    type('https://x.test/changed');
    expect(screen.getByLabelText('Unsaved changes')).toBeTruthy();
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await waitFor(() => {
      expect(f.calls).toContain('update r1 List orders GET');
    });
    await waitFor(() => {
      expect(screen.queryByLabelText('Unsaved changes')).toBeNull();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(JSON.parse(f.saved['r1'] ?? '{}')).toMatchObject({ request: { url: 'https://x.test/changed' } });
  });

  it('Given a saved request, when Save As is chosen, then the dialog opens and the copy gets its own element', async () => {
    const f = fake(TREE, stored());
    await open(f);
    fireEvent.click(screen.getByRole('button', { name: 'Save As' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    await choosePlace('Orders');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(f.calls).toContain('onSaved new1');
    });
    expect(f.calls.some((call) => call.startsWith('save c1 List orders'))).toBe(true);
  });

  it('Given a refused update, when Save is pressed, then the tab stays unsaved', async () => {
    const f = fake(TREE, stored());
    await open(f);
    type('https://x.test/changed');
    f.failWith = 'The item does not exist.';
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(f.calls.some((call) => call.startsWith('update r1'))).toBe(true);
    });
    expect(screen.getByLabelText('Unsaved changes')).toBeTruthy();
  });

  it('Given the documentation pane, when the text is edited and saved, then the description is stored and shown as Markdown', async () => {
    const f = fake(TREE, stored());
    await open(f);
    fireEvent.click(screen.getByText('Documentation'));
    expect(screen.getByText('No documentation yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit documentation' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Documentation text' }), { target: { value: '# Orders' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save documentation' }));
    await waitFor(() => {
      expect(f.calls).toContain('description r1 # Orders');
    });
    expect(screen.getByRole('heading', { name: 'Orders' })).toBeTruthy();
  });

  it('Given a request whose content cannot be read, when its tab opens, then it keeps the title and method and nothing is loaded', async () => {
    const f = fake(TREE, {});
    renderOpener(f, 'gone', 'Gone', 'PUT');
    fireEvent.click(screen.getByRole('button', { name: 'open gone' }));
    await waitFor(() => {
      expect(f.calls).toContain('read gone');
    });
    expect(screen.queryByRole('region', { name: 'Request details' })).toBeNull();
    expect(screen.getByRole('tab', { name: /Gone/ })).toBeTruthy();
  });

  it('Given a saved request whose content is not a request, when its tab opens, then the draft is not replaced', async () => {
    const f = fake(TREE, { r1: { node: REQUEST, content: 'not a request', createdBy: '' } });
    renderOpener(f, 'r1', 'List orders', 'GET');
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await screen.findByText('Documentation');
    expect(screen.getByText('Unknown')).toBeTruthy();
    expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('');
  });
});

describe('autosave and closing', () => {
  it('Given Autosave on, when a saved request is edited, then it is saved by itself after a pause; with it off the mark stays', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const f = fake(TREE, {
      r1: {
        node: REQUEST,
        content: serializeRequest(withName(newHttpRequest(), 'List orders')),
        createdBy: 'Ann',
      },
    });
    renderOpener(f, 'r1', 'List orders', 'GET');
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await screen.findByText('Documentation');
    type('https://off.test');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(f.calls.some((call) => call.startsWith('update'))).toBe(false);
    expect(screen.getByLabelText('Unsaved changes')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Autosave' }));
    type('https://on.test');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    await waitFor(() => {
      expect(f.calls.some((call) => call.startsWith('update r1'))).toBe(true);
    });
    expect(JSON.parse(f.saved['r1'] ?? '{}')).toMatchObject({ request: { url: 'https://on.test' } });
    vi.useRealTimers();
  });

  it('Given unsaved edits of a new request, when the tab is closed and Save is chosen, then the dialog asks and the tab closes after the save', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} />);
    type('https://example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Close Untitled Request' }));
    const question = await screen.findByRole('dialog', { name: /Save changes to/ });
    fireEvent.click(within(question).getByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    await choosePlace('Orders');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(screen.queryAllByRole('tab', { name: /Untitled Request/ })).toHaveLength(0);
    });
    expect(f.calls.some((call) => call.startsWith('save c1'))).toBe(true);
  });

  it('Given unsaved edits of a saved request, when the tab is closed and Save is chosen, then it is updated and closed', async () => {
    const f = fake(TREE, {
      r1: {
        node: REQUEST,
        content: serializeRequest(withName(newHttpRequest(), 'List orders')),
        createdBy: 'Ann',
      },
    });
    renderOpener(f, 'r1', 'List orders', 'GET');
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await screen.findByText('Documentation');
    type('https://close.test');
    fireEvent.click(screen.getByRole('button', { name: 'Close List orders' }));
    fireEvent.click(
      within(await screen.findByRole('dialog', { name: /Save changes to/ })).getByRole('button', { name: 'Save' }),
    );
    await waitFor(() => {
      expect(screen.queryAllByRole('tab', { name: /List orders/ })).toHaveLength(0);
    });
    expect(f.calls.some((call) => call.startsWith('update r1'))).toBe(true);
  });

  it('Given a window without saving support, when Ctrl+S is pressed, then nothing happens', () => {
    render(<MainWindow banner={null} />);
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Save As' })).toBeNull();
  });

  it('Given Ctrl+Alt+S, when pressed, then it is not a shortcut; Ctrl+Shift+S is Save as', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} />);
    fireEvent.keyDown(window, { key: 's', ctrlKey: true, altKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(window, { key: 's', ctrlKey: true, shiftKey: true });
    expect(await screen.findByRole('dialog', { name: 'Save request' })).toBeTruthy();
  });
});

describe('dialogs and failures', () => {
  it('Given a container that cannot be created, when New collection is pressed, then nothing is selected', async () => {
    const f = fake();
    f.failWith = 'No.';
    render(<MainWindow banner={null} saving={f} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'New collection' }));
    await waitFor(() => {
      expect(f.calls).toContain('createContainer undefined New Collection');
    });
    expect(within(dialog).queryAllByRole('radio', { checked: true })).toHaveLength(0);
  });

  it('Given a name that is only blanks, when a place is chosen, then Save stays off', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Save' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Request name' }), { target: { value: '   ' } });
    await choosePlace('Orders');
    expect(within(dialog).getByRole<HTMLButtonElement>('button', { name: 'Save' }).disabled).toBe(true);
  });

  it('Given a request that cannot be read because the call fails, when its tab opens, then nothing breaks', async () => {
    const f = fake();
    const failing: SaveSupport = {
      ...f,
      api: { ...f.api, read: () => Promise.reject(new Error('The main process did not answer.')) },
    };
    renderOpener(failing, 'r1', 'List orders', 'GET');
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /List orders/ })).toBeTruthy();
    });
    expect(screen.queryByRole('region', { name: 'Request details' })).toBeNull();
  });

  it('Given no open tab, when Ctrl+S is pressed, then nothing is asked', async () => {
    const f = fake();
    render(<MainWindow banner={null} saving={f} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Close Untitled Request' }));
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('the shortcuts shown on the save buttons', () => {
  it('Given the save buttons, when they are hovered, then each tooltip names the shortcut of its command', async () => {
    render(<MainWindow banner={null} saving={fake()} shortcuts={defaultShortcuts(false)} />);
    expect((await screen.findByRole('button', { name: 'Save' })).getAttribute('title')).toBe('Save (Ctrl+S)');
    expect(screen.getByRole('button', { name: 'Save As' }).getAttribute('title')).toBe('Save As (Ctrl+Shift+S)');
  });
});

describe('requests without content', () => {
  it('Given a request that was only added to the tree, when its tab opens, then it opens empty with its title and its information', async () => {
    const f = fake(TREE, { r1: { node: REQUEST } });
    renderOpener(f);
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await screen.findByText('Documentation');
    expect(fieldValue(screen.getByRole('textbox', { name: 'Request URL' }))).toBe('');
    expect(screen.getByRole('tab', { name: /List orders/ })).toBeTruthy();
  });
});
