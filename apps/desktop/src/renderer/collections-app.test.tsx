// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { newHttpRequest, serializeRequest } from '@api-client/requests';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app.js';
import { bridge } from './test-support/collections-bridge.js';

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

  it('Given a saved request, when Copy as cURL is chosen in the sidebar, then its command is put on the clipboard', async () => {
    const written: string[] = [];
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (text: string) => {
          written.push(text);
          return Promise.resolve();
        },
      },
    });
    const request = { ...newHttpRequest(), url: 'https://api.test/orders?id=1', method: 'DELETE' };
    const { bridge: b, calls } = bridge({
      'requests.read': (input) => ({
        ok: true,
        value: {
          node: {
            id: (input as { id: string }).id,
            workspaceId: 'w1',
            kind: 'request',
            name: 'List orders',
            position: 0,
            description: '',
            tags: [],
            status: 'draft',
            method: 'DELETE',
            protocol: 'http',
            createdAt: '2026-11-28T10:00:00.000Z',
            modifiedAt: '2026-11-28T10:00:00.000Z',
          },
          content: serializeRequest(request),
        },
      }),
    });
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(await within(panel).findByRole('button', { name: 'Expand Orders' }));
    fireEvent.contextMenu(await within(panel).findByText('List orders'));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Copy as cURL' }));
    await waitFor(() => {
      expect(written).toEqual([`curl 'https://api.test/orders?id=1' \\\n  -X 'DELETE' \\\n  -L`]);
    });
    expect(calls.some((c) => c.startsWith('requests.read {"id":"r1"}'))).toBe(true);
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

  it('Given a collection page, when a tag is added and the status is changed, then both changes are sent for that collection', async () => {
    const { bridge: b, calls } = bridge();
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(await within(panel).findByText('Orders'));
    const page = await screen.findByRole('region', { name: 'Collection Orders' });
    const field = within(page).getByRole('textbox', { name: 'Add tag' });
    fireEvent.change(field, { target: { value: 'payments' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() => {
      expect(calls.some((c) => c.startsWith('collections.change {"action":"tags","id":"c1","tags":["payments"]'))).toBe(
        true,
      );
    });
    fireEvent.change(within(page).getByRole('combobox', { name: 'Status' }), { target: { value: 'stable' } });
    await waitFor(() => {
      expect(calls.some((c) => c.startsWith('collections.change {"action":"status","id":"c1","status":"stable"'))).toBe(
        true,
      );
    });
  });

  it('Given a collection page, when its Variables tab is opened, then its variables and the pinned environment are shown', async () => {
    const { bridge: b, calls } = bridge({
      'variables.scope': () => ({ ok: true, variables: [] }),
      'environments.list': () => ({ environments: [] }),
    });
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(await within(panel).findByText('Orders'));
    const page = await screen.findByRole('region', { name: 'Collection Orders' });
    fireEvent.click(within(page).getByRole('tab', { name: 'Variables' }));
    expect(await within(page).findByRole('combobox', { name: 'Pinned environment' })).toBeTruthy();
    expect(calls.some((c) => c.startsWith('variables.scope ') && c.includes('"scope":"collection"'))).toBe(true);
  });

  it('Given a folder page, when it is shown, then it has no Variables tab', async () => {
    const folder = {
      id: 'f1',
      workspaceId: 'w1',
      kind: 'folder',
      name: 'Docs',
      position: 0,
      description: '',
      tags: [],
      status: 'draft',
      createdAt: '2026-11-28T10:00:00.000Z',
      modifiedAt: '2026-11-28T10:00:00.000Z',
    };
    const { bridge: b } = bridge({
      'collections.tree': () => ({ nodes: [folder] }),
      'collections.overview': () => ({
        ok: true,
        value: { node: folder, requestCount: 0, folderCount: 0, recentRuns: [] },
      }),
    });
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(await within(panel).findByText('Docs'));
    const page = await screen.findByRole('region', { name: 'Folder Docs' });
    expect(within(page).queryByRole('tab', { name: 'Variables' })).toBeNull();
  });
});
