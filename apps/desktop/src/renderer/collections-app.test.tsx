// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App, type Bridge } from './app.js';

const profile = { id: 'p1', name: 'Guest', isTemporary: true, createdAt: '2026-11-28T10:00:00.000Z' };
const workspace = {
  id: 'w1',
  profileId: 'p1',
  name: 'My Workspace',
  description: '',
  template: 'blank',
  favourite: false,
  tags: [],
  createdAt: '2026-11-28T10:00:00.000Z',
  lastOpenedAt: '2026-11-28T10:00:00.000Z',
};
const node = (id: string, kind: string, name: string, parentId?: string) => ({
  id,
  workspaceId: 'w1',
  ...(parentId === undefined ? {} : { parentId }),
  kind,
  name,
  position: 0,
  description: '',
  tags: [],
  status: 'draft',
  ...(kind === 'request' ? { method: 'GET', protocol: 'http' } : {}),
  createdAt: '2026-11-28T10:00:00.000Z',
  modifiedAt: '2026-11-28T10:00:00.000Z',
});

/** A bridge with one workspace and a tree that grows when a collection is created. */
function bridge(): { bridge: Bridge; calls: string[] } {
  const calls: string[] = [];
  const nodes = [node('c1', 'collection', 'Orders'), node('r1', 'request', 'List orders', 'c1')];
  const answers: Record<string, (request: unknown) => unknown> = {
    'session.get': () => ({ state: 'guest', profile, abandoned: 0 }),
    'profiles.list': () => ({ profiles: [] }),
    'request.methods.list': () => ({ methods: [] }),
    'workspaces.list': () => ({ recent: [workspace], all: [workspace] }),
    'workspaces.change': () => ({ ok: true, value: workspace }),
    'workspaces.overview': () => ({
      ok: true,
      value: { workspace, documents: [], elements: [], counts: {}, activity: [] },
    }),
    'collections.tree': () => ({ nodes }),
    'collections.create': (request) => {
      const created = node('c2', 'collection', (request as { name: string }).name);
      nodes.push(created);
      return { ok: true, value: created };
    },
    'collections.change': () => ({ ok: true, value: { id: 'x' } }),
    'collections.overview': (request) => {
      const found = nodes.find((n) => n.id === (request as { id: string }).id) ?? node('x', 'collection', 'x');
      return { ok: true, value: { node: found, requestCount: 0, folderCount: 0, recentRuns: [] } };
    },
  };
  const invoke: Invoke = (channel, request) => {
    calls.push(`${channel} ${JSON.stringify(request)}`);
    return Promise.resolve({ ok: true, value: answers[channel]?.(request) });
  };
  return { bridge: { invoke, onCloseRequested: () => () => undefined }, calls };
}

describe('collections in the window', () => {
  afterEach(cleanup);

  it('Given a workspace, when the Collections tab of the sidebar is shown, then the tree of the workspace is listed and a request opens in the preview tab', async () => {
    const { bridge: b, calls } = bridge();
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    await within(panel).findByText('Orders');
    expect(calls.some((c) => c.startsWith('collections.tree {"workspaceId":"w1"}'))).toBe(true);
    fireEvent.click(within(panel).getByRole('button', { name: 'Expand Orders' }));
    fireEvent.click(await within(panel).findByText('List orders'));
    expect(await screen.findByRole('tab', { name: /List orders/ })).toBeTruthy();
  });

  it('Given New > Collection, when it is chosen, then a collection is created in the workspace with an inline name and its page opens', async () => {
    const { bridge: b, calls } = bridge();
    render(<App bridge={b} />);
    await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Collection' }));
    expect(await screen.findByRole('textbox', { name: 'Name of New Collection' })).toBeTruthy();
    expect(calls.some((c) => c.startsWith('collections.create {"workspaceId":"w1","name":"New Collection"}'))).toBe(
      true,
    );
    await waitFor(() => {
      expect(screen.getByRole('region', { name: 'Collection New Collection' })).toBeTruthy();
    });
  });

  it('Given New > HTTP, when it is chosen, then a new request tab opens as before', async () => {
    const { bridge: b } = bridge();
    render(<App bridge={b} />);
    await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(await screen.findByRole('button', { name: 'HTTP' }));
    await waitFor(() => {
      expect(screen.getAllByRole('tab', { name: /Untitled Request/ }).length).toBeGreaterThan(1);
    });
  });

  it('Given a collection page, when the description is edited and an empty collection offers Add a request, then both changes are sent', async () => {
    const { bridge: b, calls } = bridge();
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(await within(panel).findByText('Orders'));
    const page = await screen.findByRole('region', { name: 'Collection Orders' });
    const field = within(page).getByRole('textbox', { name: 'Description' });
    fireEvent.change(field, { target: { value: 'About orders' } });
    fireEvent.blur(field);
    await waitFor(() => {
      expect(calls.some((c) => c.startsWith('collections.change {"action":"description","id":"c1"'))).toBe(true);
    });
    fireEvent.click(within(page).getByRole('button', { name: 'Add a request' }));
    await waitFor(() => {
      expect(calls.some((c) => c.startsWith('collections.change {"action":"addRequest","parentId":"c1"'))).toBe(true);
    });
  });
});
