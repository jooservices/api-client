// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './app.js';
import { bridge } from './test-support/collections-bridge.js';

afterEach(cleanup);

const query = () => ({
  mode: 'search',
  groups: [
    {
      kind: 'collection',
      hits: [{ id: 'c1', kind: 'collection', name: 'Orders', path: [], field: 'name', snippet: 'Orders' }],
    },
  ],
});

describe('Search in the window of a session', () => {
  it('Given the search box, when a collection is chosen, then its page opens, and the panel of find and replace lists the collections to limit to', async () => {
    const { bridge: b, calls } = bridge({ 'search.query': query });
    render(<App bridge={b} />);
    await within(await screen.findByRole('tabpanel', { name: 'Collections' })).findByText('Orders');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    fireEvent.change(await screen.findByRole('searchbox', { name: 'Search elements' }), {
      target: { value: 'orders' },
    });
    fireEvent.click(await screen.findByRole('option', { name: 'Orders' }));
    expect(await screen.findByRole('region', { name: 'Collection Orders' })).toBeTruthy();
    expect(calls.some((call) => call.startsWith('search.query ') && call.includes('"workspaceId":"w1"'))).toBe(true);
    fireEvent.keyDown(window, { key: 'F', ctrlKey: true, shiftKey: true });
    const scope = await screen.findByRole('combobox', { name: 'Scope' });
    expect([...scope.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      'Whole workspace',
      'Orders',
    ]);
  });
});
