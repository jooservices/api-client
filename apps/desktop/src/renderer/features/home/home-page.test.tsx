// @vitest-environment jsdom
import { Router } from '@api-client/ipc';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { homeGetChannel } from '../../../shared/home-channels.js';
import { createHomeApi, type HomeApi, type HomeView } from './api.js';
import { HomePage } from './home-page.js';

afterEach(cleanup);

const workspace = {
  id: 'w1',
  profileId: 'p1',
  name: 'Alpha',
  description: '',
  template: 'blank' as const,
  favourite: false,
  tags: [],
  createdAt: '2026-11-28T10:00:00.000Z',
  lastOpenedAt: '2026-11-28T10:00:00.000Z',
};

const element = (id: string, kind: 'collection' | 'request', method?: string): HomeView['elements'][number] => ({
  id,
  name: `name-${id}`,
  kind,
  ...(method === undefined ? {} : { method }),
  workspaceId: 'w1',
  workspaceName: 'Alpha',
  modifiedAt: '2026-11-28T10:00:00.000Z',
});

const empty: HomeView = { elements: [], workspaces: [workspace], runs: [], attention: [] };

function page(view: HomeView): {
  readonly calls: string[];
  readonly api: HomeApi;
  readonly handlers: Record<'request' | 'collection' | 'newRequest' | 'newCollection', ReturnType<typeof vi.fn>>;
} {
  const calls: string[] = [];
  const handlers = {
    request: vi.fn(),
    collection: vi.fn(),
    newRequest: vi.fn(),
    newCollection: vi.fn(),
  };
  const api: HomeApi = {
    get: () => {
      calls.push('get');
      return Promise.resolve(view);
    },
  };
  render(
    <HomePage
      api={api}
      refreshKey={0}
      onOpenRequest={handlers.request}
      onOpenCollection={handlers.collection}
      onNewRequest={handlers.newRequest}
      onNewCollection={handlers.newCollection}
    />,
  );
  return { calls, api, handlers };
}

describe('Home page', () => {
  it('Given a profile with recent work, when Home is shown, then it lists recent elements, workspaces and the quick actions', async () => {
    const { handlers } = page({
      ...empty,
      elements: [element('r1', 'request', 'POST'), element('c1', 'collection')],
    });
    const recent = await screen.findByRole('list', { name: 'Recent elements' });
    expect(within(recent).getByRole('button', { name: 'POST name-r1' })).toBeTruthy();
    expect(within(recent).getByRole('button', { name: 'name-c1' })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Workspaces' })).getByText('Alpha')).toBeTruthy();
    const quick = screen.getByRole('region', { name: 'Quick actions' });
    expect(within(quick).getByRole('button', { name: 'Import' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(within(quick).getByRole('button', { name: 'New request' }));
    fireEvent.click(within(quick).getByRole('button', { name: 'New collection' }));
    fireEvent.click(within(recent).getByRole('button', { name: 'POST name-r1' }));
    fireEvent.click(within(recent).getByRole('button', { name: 'name-c1' }));
    expect(handlers.newRequest).toHaveBeenCalledOnce();
    expect(handlers.newCollection).toHaveBeenCalledOnce();
    expect(handlers.request).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }));
    expect(handlers.collection).toHaveBeenCalledWith(expect.objectContaining({ id: 'c1' }));
  });

  it('Given a request without a method, when Home is shown, then it is listed as GET', async () => {
    page({ ...empty, elements: [element('r1', 'request')] });
    expect(await screen.findByRole('button', { name: 'GET name-r1' })).toBeTruthy();
  });

  it('Given no recent work, when Home is shown, then it says so and still offers the quick actions', async () => {
    page(empty);
    expect(await screen.findByText('Nothing here yet. Create a request or a collection to start.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New request' })).toBeTruthy();
  });

  it('Given no runs and nothing that needs attention, when Home is shown, then neither section appears', async () => {
    page(empty);
    await screen.findByRole('region', { name: 'Workspaces' });
    expect(screen.queryByRole('region', { name: 'Recent runs' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Needs your attention' })).toBeNull();
  });

  it('Given recent runs, when Home is shown, then each run shows its result', async () => {
    page({
      ...empty,
      runs: [{ id: 'run1', name: 'Smoke', at: '2026-11-28T10:00:00.000Z', passed: 7, failed: 2 }],
    });
    const runs = await screen.findByRole('region', { name: 'Recent runs' });
    expect(within(runs).getByText('Smoke: 7 passed, 2 failed')).toBeTruthy();
  });

  it('Given failed scheduled runs, stopped mocks and folder-sync conflicts, when Home is shown, then Needs your attention lists them with links', async () => {
    page({
      ...empty,
      attention: [
        { id: 'a1', kind: 'scheduled-run', text: 'Nightly run failed', link: '#runs/1' },
        { id: 'a2', kind: 'mock', text: 'Orders mock stopped', link: '#mocks/2' },
        { id: 'a3', kind: 'folder-sync', text: 'Conflict in git folder', link: '#sync/3' },
      ],
    });
    const attention = await screen.findByRole('region', { name: 'Needs your attention' });
    const links = within(attention).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Nightly run failed', '#runs/1'],
      ['Orders mock stopped', '#mocks/2'],
      ['Conflict in git folder', '#sync/3'],
    ]);
  });

  it('Given a changed refresh key, when Home is shown again, then the page is read again', async () => {
    const { api } = page(empty);
    await screen.findByRole('region', { name: 'Workspaces' });
    const get = vi.fn(api.get);
    const handlers = { request: vi.fn(), collection: vi.fn(), newRequest: vi.fn(), newCollection: vi.fn() };
    const { rerender } = render(
      <HomePage
        api={{ get }}
        refreshKey={1}
        onOpenRequest={handlers.request}
        onOpenCollection={handlers.collection}
        onNewRequest={handlers.newRequest}
        onNewCollection={handlers.newCollection}
      />,
    );
    await waitFor(() => {
      expect(get).toHaveBeenCalledTimes(1);
    });
    rerender(
      <HomePage
        api={{ get }}
        refreshKey={2}
        onOpenRequest={handlers.request}
        onOpenCollection={handlers.collection}
        onNewRequest={handlers.newRequest}
        onNewCollection={handlers.newCollection}
      />,
    );
    await waitFor(() => {
      expect(get).toHaveBeenCalledTimes(2);
    });
  });

  it('Given a page that is closed before its answer arrives, when the answer comes, then it is ignored', () => {
    let answer: (view: HomeView) => void = () => undefined;
    const api: HomeApi = {
      get: () =>
        new Promise<HomeView>((resolve) => {
          answer = resolve;
        }),
    };
    const { unmount } = render(
      <HomePage
        api={api}
        refreshKey={0}
        onOpenRequest={vi.fn()}
        onOpenCollection={vi.fn()}
        onNewRequest={vi.fn()}
        onNewCollection={vi.fn()}
      />,
    );
    unmount();
    answer(empty);
    expect(screen.queryByRole('region', { name: 'Home' })).toBeNull();
  });
});

describe('Home api', () => {
  it('Given the channel, when the page is read, then the typed answer comes back through the bridge', async () => {
    const router = new Router({ isTrustedSender: () => true, onRejected: () => undefined });
    router.register(homeGetChannel, () => Promise.resolve(empty));
    const api = createHomeApi((channel, request) => router.handle(channel, 'app://bundle/', request));
    expect(await api.get()).toEqual(empty);
  });
});
