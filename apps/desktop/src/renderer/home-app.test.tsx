// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app.js';
import { bridge } from './test-support/collections-bridge.js';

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

const home = () => ({
  elements: [
    {
      id: 'c1',
      name: 'Orders',
      kind: 'collection',
      workspaceId: 'w1',
      workspaceName: 'My Workspace',
      modifiedAt: '2026-11-28T10:00:00.000Z',
    },
  ],
  workspaces: [workspace],
  runs: [],
  attention: [],
});

describe('Home in the window of a session', () => {
  afterEach(cleanup);

  it('Given recent work, when Home is chosen and a recent collection is clicked, then its page opens in the window', async () => {
    const { bridge: b, calls } = bridge({ 'home.get': home });
    render(<App bridge={b} />);
    await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    const recent = await screen.findByRole('list', { name: 'Recent elements' });
    fireEvent.click(within(recent).getByRole('button', { name: 'Orders' }));
    expect(await screen.findByRole('region', { name: 'Collection Orders' })).toBeTruthy();
    expect(calls.some((call) => call.startsWith('home.get'))).toBe(true);
  });
});
