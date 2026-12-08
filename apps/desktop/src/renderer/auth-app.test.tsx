// @vitest-environment jsdom
import { newHttpRequest } from '@api-client/requests';
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ExecutionApi } from './features/request/execution-api.js';
import { App } from './app.js';
import { CollectionPage } from './features/collections/collection-page.js';
import { unavailableExecution, useExecutions } from './shell/use-executions.js';
import { bridge } from './test-support/collections-bridge.js';

afterEach(cleanup);

const TYPES = [
  {
    id: 'inherit',
    label: 'Inherit auth from parent',
    help: 'Follows the parent.',
    helpUrl: 'https://d.test/i',
    available: true,
    inheritOnly: true,
  },
  { id: 'none', label: 'No Auth', help: 'No authorization.', helpUrl: 'https://d.test/n', available: true },
  { id: 'bearer', label: 'Bearer Token', help: 'Sends a token.', helpUrl: 'https://d.test/b', available: true },
];

/** The collection "Orders" (c1) provides Bearer; the request "List orders" (r1) inherits. */
function authBridge(): ReturnType<typeof bridge> {
  const stored = new Map<string, unknown>([['c1', { type: 'bearer', fields: { token: 'parent-token' } }]]);
  return bridge({
    'auth.types': () => ({ types: TYPES }),
    'auth.get': (request) => ({
      config: stored.get((request as { ownerId: string }).ownerId) ?? { type: 'inherit', fields: {} },
    }),
    'auth.set': (request) => {
      const { ownerId, config } = request as { ownerId: string; config: unknown };
      stored.set(ownerId, config);
      return { ok: true, config };
    },
    'auth.effective': (request) => {
      const { own } = request as { own: { type: string; fields: Record<string, string> } };
      const parent = stored.get('c1') as { fields: Record<string, string> };
      const used = own.type === 'inherit' ? parent : own;
      const headers = [{ name: 'Authorization', value: `Bearer ${used.fields['token'] ?? ''}` }];
      return own.type === 'inherit'
        ? { source: 'ancestor', provider: { id: 'c1', name: 'Orders', kind: 'collection' }, headers }
        : { source: 'own', headers };
    },
    'requests.save': (request) => ({
      ok: true,
      value: {
        id: 'new1',
        workspaceId: 'w1',
        parentId: (request as { parentId: string }).parentId,
        kind: 'request',
        name: (request as { name: string }).name,
        position: 0,
        description: '',
        tags: [],
        status: 'draft',
        method: 'GET',
        protocol: 'http',
        createdAt: '2026-11-28T10:00:00.000Z',
        modifiedAt: '2026-11-28T10:00:00.000Z',
      },
    }),
  });
}

describe('authorization in the window', () => {
  it('Given a collection, when its Authorization tab is opened and Bearer is chosen, then the configuration is saved in its workspace', async () => {
    const { bridge: b, calls } = authBridge();
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(await within(panel).findByText('Orders'));
    const page = await screen.findByRole('region', { name: 'Collection Orders' });
    fireEvent.click(within(page).getByRole('tab', { name: 'Authorization' }));
    const type = await within(page).findByLabelText<HTMLSelectElement>('Auth Type');
    expect(type.value).toBe('bearer');
    expect(within(page).getByRole('link', { name: 'Learn more' }).getAttribute('href')).toBe('https://d.test/b');
    fireEvent.change(within(page).getByLabelText('Token'), { target: { value: 'new-token' } });
    await waitFor(() => {
      expect(
        calls.some(
          (call) =>
            call.startsWith('auth.set {"ownerId":"c1","workspaceId":"w1"') && call.includes('"token":"new-token"'),
        ),
      ).toBe(true);
    });
  });

  it('Given a request that inherits, when Edit in parent is pressed, then the page of the collection opens on its Authorization tab', async () => {
    const { bridge: b } = authBridge();
    render(<App bridge={b} />);
    const panel = await screen.findByRole('tabpanel', { name: 'Collections' });
    await within(panel).findByText('Orders');
    fireEvent.click(within(panel).getByRole('button', { name: 'Expand Orders' }));
    fireEvent.click(await within(panel).findByText('List orders'));
    fireEvent.click(await screen.findByRole('tab', { name: 'Authorization' }));
    expect(await screen.findByText(/Inherits authorization from the collection "Orders"/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit in parent' }));
    const page = await screen.findByRole('region', { name: 'Collection Orders' });
    expect(within(page).getByRole('tab', { name: 'Authorization', selected: true })).toBeTruthy();
    expect(await within(page).findByLabelText('Token')).toBeTruthy();
  });

  it('Given a new request with Bearer chosen, when it is saved into a collection, then its authorization is stored for the new request', async () => {
    const { bridge: b, calls } = authBridge();
    render(<App bridge={b} />);
    await screen.findByRole('tabpanel', { name: 'Collections' });
    fireEvent.click(screen.getByRole('button', { name: 'New' }));
    fireEvent.click(await screen.findByRole('button', { name: 'HTTP' }));
    const tabs = await screen.findAllByRole('tab', { name: 'Authorization' });
    const last = tabs.at(-1);
    if (last === undefined) throw new Error('The request tab has no Authorization tab.');
    fireEvent.click(last);
    fireEvent.change(await screen.findByLabelText('Auth Type'), { target: { value: 'bearer' } });
    fireEvent.change(screen.getByLabelText('Token'), { target: { value: 'draft-token' } });
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Save request' });
    fireEvent.click(await within(dialog).findByRole('radio', { name: 'Orders' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(
        calls.some(
          (call) => call.startsWith('auth.set {"ownerId":"new1","workspaceId":"w1"') && call.includes('draft-token'),
        ),
      ).toBe(true);
    });
  });
});

describe('the collection page without authorization', () => {
  const overview = {
    node: {
      id: 'c1',
      workspaceId: 'w1',
      kind: 'collection' as const,
      name: 'Orders',
      position: 0,
      description: '',
      tags: [],
      status: 'draft',
      createdAt: '2026-11-28T10:00:00.000Z',
      modifiedAt: '2026-11-28T10:00:00.000Z',
    },
    requestCount: 0,
    folderCount: 0,
    recentRuns: [],
  };
  const page = (extra: { authorization?: React.ReactNode; initialTab?: string }): React.ReactNode => (
    <CollectionPage
      overview={overview}
      onDescription={() => undefined}
      onTags={() => undefined}
      onStatus={() => undefined}
      onAddRequest={() => undefined}
      {...extra}
    />
  );

  it('Given no Authorization content, then the tab says it arrives later; given content and a first tab, then that is shown', () => {
    render(page({}));
    fireEvent.click(screen.getByRole('tab', { name: 'Authorization' }));
    expect(screen.getByText(/Authorization is set up/)).toBeTruthy();
    cleanup();
    render(page({ authorization: <p>auth content</p>, initialTab: 'Authorization' }));
    expect(screen.getByText('auth content')).toBeTruthy();
  });
});

describe('what a send carries', () => {
  const sent: unknown[] = [];
  const api: ExecutionApi = {
    ...unavailableExecution,
    send: (input) => {
      sent.push(input);
      return new Promise(() => undefined);
    },
  };
  const authOfLast = (): unknown => (sent.at(-1) as { auth?: unknown }).auth;

  it('Given an unsaved request with an authorization draft, then it is sent; a saved request sends none, its stored one is used', () => {
    const { result } = renderHook(() => useExecutions(api, 'w1', (tabId) => (tabId === 'saved' ? 'r1' : undefined)));
    const draft = { ...newHttpRequest(), url: 'http://h.test/', auth: { type: 'bearer', fields: { token: 't' } } };
    act(() => {
      result.current.send('new', draft, false);
    });
    expect(authOfLast()).toEqual({ type: 'bearer', fields: { token: 't' } });
    act(() => {
      result.current.send('saved', draft, false);
    });
    expect(authOfLast()).toBeUndefined();
    act(() => {
      result.current.send('plain', newHttpRequest(), false);
    });
    expect(authOfLast()).toBeUndefined();
  });

  it('Given the generated Authorization header is switched off, then the send says No Auth, so the parent is not used either', () => {
    const { result } = renderHook(() => useExecutions(api, 'w1', () => 'r1'));
    const off = { ...newHttpRequest(), url: 'http://h.test/', disabledGenerated: ['authorization'] };
    act(() => {
      result.current.send('saved', off, false);
    });
    expect(authOfLast()).toEqual({ type: 'none', fields: {} });
  });
});
