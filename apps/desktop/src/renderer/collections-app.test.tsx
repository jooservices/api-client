// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
});
