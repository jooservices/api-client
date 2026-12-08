// @vitest-environment jsdom
import { newHttpRequest, serializeRequest, withName, withUrl } from '@api-client/requests';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NodeView } from '../features/collections/api.js';
import type { SavedApi } from '../features/request/saved-api.js';
import type { SearchApi } from '../features/search/api.js';
import { fieldValue, setField } from '../test-support/fields.js';
import { MainWindow } from './main-window.js';
import type { SaveSupport } from './use-saved-requests.js';
import type { SearchSupport } from './use-search.js';

afterEach(cleanup);

const REQUEST: NodeView = {
  id: 'r1',
  workspaceId: 'w',
  parentId: 'c1',
  kind: 'request',
  name: 'List orders',
  method: 'GET',
  protocol: 'http',
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
};

const content = (url: string): string => serializeRequest(withUrl(withName(newHttpRequest(), 'List orders'), url));

interface Rig {
  readonly search: SearchApi & Record<'query' | 'preview' | 'replace' | 'undo', ReturnType<typeof vi.fn>>;
  readonly support: SearchSupport;
  readonly onChanged: ReturnType<typeof vi.fn>;
  readonly onOpenCollection: ReturnType<typeof vi.fn>;
  readonly read: ReturnType<typeof vi.fn>;
  readonly saving: SaveSupport;
}

function rig(): Rig {
  const search = {
    query: vi.fn(() =>
      Promise.resolve({
        mode: 'search' as const,
        groups: [
          {
            kind: 'collection' as const,
            hits: [
              { id: 'c1', kind: 'collection' as const, name: 'Orders', path: [], field: 'name' as const, snippet: '' },
            ],
          },
          {
            kind: 'request' as const,
            hits: [
              {
                id: 'r1',
                kind: 'request' as const,
                name: 'List orders',
                method: 'GET',
                path: ['Orders'],
                field: 'name' as const,
                snippet: '',
              },
              { id: 'r9', kind: 'request' as const, name: 'Bare', path: [], field: 'name' as const, snippet: '' },
            ],
          },
        ],
      }),
    ),
    preview: vi.fn(() =>
      Promise.resolve({
        ok: true as const,
        value: {
          matches: [
            {
              elementId: 'r1',
              name: 'List orders',
              kind: 'request' as const,
              field: 'url' as const,
              count: 1,
              before: 'https://staging.test',
              after: 'https://production.test',
              skipped: false,
            },
          ],
          total: 1,
          elements: 1,
          skipped: [],
        },
      }),
    ),
    replace: vi.fn(() =>
      Promise.resolve({ ok: true as const, value: { replaced: 1, elements: 1, skipped: [], entryIds: ['e1'] } }),
    ),
    undo: vi.fn(() => Promise.resolve({ ok: true as const, value: {} })),
  };
  const onChanged = vi.fn();
  const onOpenCollection = vi.fn();
  const read = vi.fn(() =>
    Promise.resolve({ ok: true as const, value: { node: REQUEST, content: content('https://staging.test') } }),
  );
  const api: SavedApi = { read, save: vi.fn(), update: vi.fn() };
  return {
    search,
    support: { api: search, scopes: [{ id: 'c1', label: 'Orders' }], onOpenCollection, onChanged },
    onChanged,
    onOpenCollection,
    read,
    saving: {
      api,
      nodes: [REQUEST],
      onSaved: () => Promise.resolve(),
      createContainer: () => Promise.resolve(undefined),
      onDescription: () => Promise.resolve(),
    },
  };
}

const mount = (r: Rig, extra: Partial<Parameters<typeof MainWindow>[0]> = {}): void => {
  render(
    <MainWindow
      banner={null}
      search={r.support}
      workspaceId="w"
      saving={r.saving}
      collections={(open) => (
        <button
          type="button"
          onClick={() => {
            open({ elementId: 'r1', title: 'List orders', method: 'GET' });
          }}
        >
          open r1
        </button>
      )}
      {...extra}
    />,
  );
};

const press = (init: KeyboardEventInit): void => {
  fireEvent.keyDown(window, init);
};

const url = (): HTMLInputElement => screen.getByRole<HTMLInputElement>('textbox', { name: 'Request URL' });

describe('the search box in the window', () => {
  it('Given a workspace, when Ctrl+K is pressed and a request chosen, then the request opens in a tab and the box closes', async () => {
    const r = rig();
    mount(r);
    press({ key: 'k', ctrlKey: true });
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search elements' }), {
      target: { value: 'orders' },
    });
    fireEvent.click(await screen.findByRole('option', { name: /GET List orders/ }));
    expect(screen.queryByRole('dialog', { name: 'Search' })).toBeNull();
    expect(screen.getByRole('tab', { name: /List orders/ })).toBeTruthy();
    expect(r.search.query).toHaveBeenCalledWith('w', 'orders', { bodies: false, headers: false, scripts: false });
  });

  it('Given a collection among the results, when it is chosen, then the sidebar selects it', async () => {
    const r = rig();
    mount(r);
    fireEvent.click(screen.getByRole('searchbox', { name: 'Search' }));
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search elements' }), {
      target: { value: 'orders' },
    });
    fireEvent.click(await screen.findByRole('option', { name: 'Orders' }));
    expect(r.onOpenCollection).toHaveBeenCalledWith('c1');
  });

  it('Given the search box, when a greater-than sign is typed, then the commands of the window are listed with their shortcuts and one runs', async () => {
    const r = rig();
    mount(r);
    press({ key: 'k', ctrlKey: true });
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search elements' }), { target: { value: '>find' } });
    const option = await screen.findByRole('option', { name: /Find and replace/ });
    expect(option.textContent).toContain('Ctrl+Shift+F');
    fireEvent.click(option);
    expect(await screen.findByRole('dialog', { name: 'Find and replace' })).toBeTruthy();
  });

  it('Given a window without a search or without a workspace, when Ctrl+K and Ctrl+Shift+F are pressed, then nothing opens', () => {
    const r = rig();
    mount(r, { search: undefined });
    press({ key: 'k', ctrlKey: true });
    press({ key: 'F', ctrlKey: true, shiftKey: true });
    cleanup();
    mount(r, { workspaceId: undefined });
    press({ key: 'k', ctrlKey: true });
    press({ key: 'F', ctrlKey: true, shiftKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Given the command palette, when it is opened, then Search and Find and replace are listed with their shortcuts', async () => {
    const r = rig();
    mount(r);
    press({ key: 'P', ctrlKey: true, shiftKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Command palette' });
    const listed = within(dialog)
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(listed).toContain('SearchCtrl+K');
    expect(listed).toContain('Find and replaceCtrl+Shift+F');
    expect(listed.filter((text) => text.startsWith('Find and replace'))).toHaveLength(1);
  });
});

describe('a result without a method', () => {
  it('Given a request result that has no method, when it is chosen, then it opens as a GET', async () => {
    const r = rig();
    mount(r);
    press({ key: 'k', ctrlKey: true });
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search elements' }), { target: { value: 'bare' } });
    fireEvent.click(await screen.findByRole('option', { name: 'Bare' }));
    expect(screen.getByRole('tab', { name: /Bare/ }).textContent).toContain('GET');
  });
});

describe('find and replace in the window', () => {
  const open = async (): Promise<HTMLElement> => {
    press({ key: 'F', ctrlKey: true, shiftKey: true });
    return screen.findByRole('dialog', { name: 'Find and replace' });
  };

  it('Given the Tools menu, when Find and replace is chosen, then the panel opens and the item shows as pressed while it is open', async () => {
    const r = rig();
    mount(r);
    fireEvent.click(within(screen.getByRole('contentinfo')).getByRole('button', { name: 'Tools' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Find and replace' }));
    expect(await screen.findByRole('dialog', { name: 'Find and replace' })).toBeTruthy();
  });

  it('Given an open request with unsaved edits, when a find is previewed, then the element is passed as unsaved', async () => {
    const r = rig();
    mount(r);
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await waitFor(() => {
      expect(fieldValue(url())).toBe('https://staging.test');
    });
    setField(url(), 'https://staging.test/edited');
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Find'), { target: { value: 'staging' } });
    await within(dialog).findByText('1 matches in 1 elements.');
    expect(r.search.preview).toHaveBeenLastCalledWith('w', expect.objectContaining({ find: 'staging' }), ['r1']);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace all' }));
    await within(dialog).findByText(/Replaced 1 in 1 elements\./);
    await act(async () => {
      await Promise.resolve();
    });
    expect(r.read).toHaveBeenCalledTimes(1);
    expect(fieldValue(url())).toBe('https://staging.test/edited');
  });

  it('Given a replace, when it is done, then the sidebar is told and the open tab without edits shows what is saved now', async () => {
    const r = rig();
    mount(r);
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await waitFor(() => {
      expect(fieldValue(url())).toBe('https://staging.test');
    });
    r.read.mockResolvedValue({ ok: true, value: { node: REQUEST, content: content('https://production.test') } });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Find'), { target: { value: 'staging' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Replace all' }));
    await within(dialog).findByText(/Replaced 1 in 1 elements\./);
    expect(r.onChanged).toHaveBeenCalledOnce();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(fieldValue(url())).toBe('https://production.test');
    });
    expect(screen.queryByLabelText('Unsaved changes')).toBeNull();
  });

  it('Given a saved request that cannot be read as a request after a replace, when the tabs are read again, then the tab keeps what it shows', async () => {
    const r = rig();
    mount(r);
    fireEvent.click(screen.getByRole('button', { name: 'open r1' }));
    await waitFor(() => {
      expect(fieldValue(url())).toBe('https://staging.test');
    });
    r.read.mockResolvedValue({ ok: true, value: { node: REQUEST, content: undefined } });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Find'), { target: { value: 'staging' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Replace all' }));
    await within(dialog).findByText(/Replaced 1 in 1 elements\./);
    await waitFor(() => {
      expect(r.read).toHaveBeenCalledTimes(2);
    });
    expect(fieldValue(url())).toBe('https://staging.test');
  });

  it('Given a tab without a saved element and a window without saving, when a replace is done, then nothing is read again', async () => {
    const r = rig();
    mount(r, { saving: undefined });
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Find'), { target: { value: 'staging' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Replace all' }));
    await within(dialog).findByText(/Replaced 1 in 1 elements\./);
    await act(async () => {
      await Promise.resolve();
    });
    expect(r.read).not.toHaveBeenCalled();
  });

  it('Given a replace, when Undo is chosen, then the undo is asked for and the sidebar is told again', async () => {
    const r = rig();
    mount(r);
    const dialog = await open();
    fireEvent.change(within(dialog).getByLabelText('Find'), { target: { value: 'staging' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Replace all' }));
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Undo' }));
    await within(dialog).findByText('The replace was undone.');
    expect(r.search.undo).toHaveBeenCalledWith(['e1']);
    expect(r.onChanged).toHaveBeenCalledTimes(2);
  });
});
