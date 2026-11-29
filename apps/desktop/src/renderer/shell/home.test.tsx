// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomeApi, HomeView } from '../features/home/api.js';
import { MainWindow } from './main-window.js';
import type { ElementRef } from './tab-store.js';

afterEach(cleanup);

const view: HomeView = {
  elements: [
    {
      id: 'r1',
      name: 'List users',
      kind: 'request',
      method: 'GET',
      workspaceId: 'w1',
      workspaceName: 'Alpha',
      modifiedAt: '2026-11-28T10:00:00.000Z',
    },
    {
      id: 'r2',
      name: 'Bare request',
      kind: 'request',
      workspaceId: 'w1',
      workspaceName: 'Alpha',
      modifiedAt: '2026-11-28T09:30:00.000Z',
    },
    {
      id: 'c1',
      name: 'Orders',
      kind: 'collection',
      workspaceId: 'w1',
      workspaceName: 'Alpha',
      modifiedAt: '2026-11-28T09:00:00.000Z',
    },
  ],
  workspaces: [],
  runs: [],
  attention: [],
};

const api: HomeApi = { get: () => Promise.resolve(view) };
const sidebar: readonly ElementRef[] = [{ elementId: 'e1', title: 'Sidebar request', method: 'GET' }];

const tabs = (): HTMLElement[] => within(screen.getByRole('tablist', { name: 'Open requests' })).queryAllByRole('tab');

function show(options: { onOpenCollection?: (id: string) => void; onCreateCollection?: () => void } = {}): void {
  const create = options.onCreateCollection === undefined ? {} : { onCreateCollection: options.onCreateCollection };
  render(
    <MainWindow
      banner={null}
      elements={sidebar}
      home={{ api, onOpenCollection: options.onOpenCollection ?? vi.fn() }}
      {...create}
    />,
  );
}

describe('Home in the main window', () => {
  it('Given an open request tab, when Home is chosen, then the Home page replaces the tab content and the tabs stay', async () => {
    show();
    expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(await screen.findByRole('region', { name: 'Home' })).toBeTruthy();
    expect(tabs()).toHaveLength(1);
  });

  it('Given Home, when a recent request is chosen, then it opens in the preview tab and Home closes', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(await screen.findByRole('button', { name: 'GET List users' }));
    expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
    expect(tabs().some((tab) => tab.textContent.includes('List users'))).toBe(true);
  });

  it('Given Home, when a recent request without a method is chosen, then it opens as a GET request', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(await screen.findByRole('button', { name: 'GET Bare request' }));
    expect(tabs().some((tab) => tab.textContent.includes('Bare request'))).toBe(true);
  });

  it('Given Home, when a recent collection is chosen, then the sidebar is asked to select it and Home closes', async () => {
    const onOpenCollection = vi.fn();
    show({ onOpenCollection });
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Orders' }));
    expect(onOpenCollection).toHaveBeenCalledWith('c1');
    expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
  });

  it('Given Home, when New request is chosen, then a new tab opens and Home closes', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New request' }));
    expect(tabs()).toHaveLength(2);
    expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
  });

  it('Given Home, when New collection is chosen, then the window creates a collection; without that support nothing happens', async () => {
    const onCreateCollection = vi.fn();
    show({ onCreateCollection });
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New collection' }));
    expect(onCreateCollection).toHaveBeenCalledOnce();
    cleanup();
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New collection' }));
    expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
  });

  it('Given Home, when a tab is selected, a new tab is opened or a sidebar element is opened, then Home closes each time', async () => {
    show();
    for (const action of [
      () => {
        fireEvent.click(first(tabs()));
      },
      () => {
        fireEvent.click(screen.getByRole('button', { name: /New tab|Open a new tab|\+/ }));
      },
    ]) {
      fireEvent.click(screen.getByRole('button', { name: 'Home' }));
      await screen.findByRole('region', { name: 'Home' });
      action();
      await waitFor(() => {
        expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
      });
    }
  });

  it('Given Home, when an element of the sidebar is opened, then Home closes', async () => {
    show();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    await screen.findByRole('region', { name: 'Home' });
    fireEvent.click(screen.getByRole('button', { name: /GET Sidebar request/ }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
    });
  });

  it('Given the last tab is closed, when no tab is open, then Home is shown without being asked for', async () => {
    show();
    fireEvent.click(
      within(screen.getByRole('tablist', { name: 'Open requests' })).getByRole('button', { name: /Close/ }),
    );
    expect(await screen.findByRole('region', { name: 'Home' })).toBeTruthy();
  });

  it('Given a window without Home support, when the Home button is pressed, then nothing changes', () => {
    render(<MainWindow banner={null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
    expect(tabs()).toHaveLength(1);
  });
});

function first<T>(items: readonly T[]): T {
  const item = items[0];
  if (item === undefined) throw new Error('Missing item');
  return item;
}
