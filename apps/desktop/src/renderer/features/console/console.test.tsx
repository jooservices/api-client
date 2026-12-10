// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConsoleApi, ConsoleListing, ConsoleView } from './api.js';
import { createConsoleApi } from './api.js';
import { ConsoleDrawer } from './console-drawer.js';
import { NO_FILTER, bodyText, filterViews, statusOf, timeOf, viewText } from './filter.js';

const view = (id: string, overrides: Partial<ConsoleView['entry']> = {}, masked = true): ConsoleView => ({
  masked,
  rawRequest: `GET /${id} HTTP/1.1\nAuthorization: ${masked ? '***' : 'Bearer real-secret'}\n\n`,
  entry: {
    id,
    at: '2026-11-28T10:00:01.234Z',
    level: 'info',
    kind: 'network',
    method: 'GET',
    url: `https://api.test/${id}`,
    outcome: 'completed',
    statusCode: 200,
    statusMessage: 'OK',
    totalMs: 12,
    network: { remoteAddress: '10.0.0.1:443', httpVersion: '1.1', clientCertificate: 'api.test:8443' },
    requestHeaders: [{ name: 'Authorization', value: masked ? '***' : 'Bearer real-secret' }],
    responseHeaders: [{ name: 'Content-Type', value: 'application/json' }],
    responseBody: { text: '{"ok":true}', sizeBytes: 11, omitted: 'none' },
    ...overrides,
  },
});

function fakeApi(
  initial: readonly ConsoleView[],
  dropped = 0,
): ConsoleApi & { listings: number; cleared: number; rawAsked: string[] } {
  let current = initial;
  const api = {
    listings: 0,
    cleared: 0,
    rawAsked: [] as string[],
    list: (): Promise<ConsoleListing> => {
      api.listings += 1;
      return Promise.resolve({ views: current, dropped });
    },
    raw: (id: string): Promise<ConsoleView | undefined> => {
      api.rawAsked.push(id);
      const found = current.find((candidate) => candidate.entry.id === id);
      return Promise.resolve(found === undefined ? undefined : view(id, found.entry, false));
    },
    clear: (): Promise<void> => {
      api.cleared += 1;
      current = [];
      return Promise.resolve();
    },
  };
  return api;
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('console filters and text', () => {
  const ok = view('a');
  const warn = view('b', { level: 'warn', statusCode: 404, statusMessage: 'Not Found' });
  const failed = view('c', { level: 'error', outcome: 'failed', statusCode: undefined, errorMessage: 'ENOTFOUND' });

  it('Given entries, when filtered by level, type, text and hide network, then only matching ones remain', () => {
    const all = [ok, warn, failed];
    expect(filterViews(all, NO_FILTER)).toHaveLength(3);
    expect(filterViews(all, { ...NO_FILTER, level: 'warn' })).toEqual([warn]);
    expect(filterViews(all, { ...NO_FILTER, type: 'network' })).toHaveLength(3);
    expect(filterViews(all, { ...NO_FILTER, text: ' not found ' })).toEqual([warn]);
    expect(filterViews(all, { ...NO_FILTER, text: 'enotfound' })).toEqual([failed]);
    expect(filterViews(all, { ...NO_FILTER, hideNetwork: true })).toEqual([]);
    expect(filterViews(all, { ...NO_FILTER, type: 'log' })).toEqual([]);
    const log = view('l', { kind: 'log' });
    expect(filterViews([ok, log], { ...NO_FILTER, type: 'log' })).toEqual([log]);
    expect(filterViews([ok, log], { ...NO_FILTER, hideNetwork: true })).toEqual([log]);
  });

  it('Given an entry, when described, then the status, time and text are short and complete', () => {
    expect(statusOf(ok)).toBe('200 OK');
    expect(statusOf(view('s', { statusMessage: undefined }))).toBe('200');
    expect(statusOf(failed)).toBe('failed');
    expect(timeOf('2026-11-28T10:00:01.234Z')).toBe('10:00:01.234');
    const text = viewText(failed);
    expect(text).toContain('ERROR GET https://api.test/c failed 12 ms');
    expect(text).toContain('Error: ENOTFOUND');
    expect(viewText(view('n', { totalMs: undefined }))).not.toContain(' ms');
  });

  it('Given bodies, when shown as text, then an omitted body is a note and no body is empty', () => {
    expect(bodyText(undefined)).toBe('');
    expect(bodyText({ text: '', sizeBytes: 9, omitted: 'binary' })).toBe('[binary body, 9 bytes]');
    expect(bodyText({ text: 'x', sizeBytes: 1, omitted: 'none' })).toBe('x');
  });
});

describe('console warnings', () => {
  const warned = view('w', { level: 'warn', warnings: ['Undefined variable {{token}}: it was sent as written.'] });

  it('Given an entry with warnings, when its text is built, then every warning is part of it and can be searched', () => {
    expect(viewText(warned)).toContain('Warning: Undefined variable {{token}}: it was sent as written.');
    expect(filterViews([warned, view('x')], { ...NO_FILTER, text: '{{token}}' })).toEqual([warned]);
    expect(viewText(view('plain'))).not.toContain('Warning:');
  });

  it('Given an entry with warnings, when it is expanded, then each warning is shown as a notice', async () => {
    render(<ConsoleDrawer api={fakeApi([warned])} refreshKey={0} onClose={() => undefined} />);
    await screen.findByText(/GET https:\/\/api\.test\/w/);
    expect(screen.getByRole('status', { name: '' }).textContent).toBe(
      'Undefined variable {{token}}: it was sent as written.',
    );
  });
});

describe('console api', () => {
  it('Given the channels, when the api is used, then list, raw and clear go through them', async () => {
    const calls: [string, unknown][] = [];
    const entry = view('a').entry;
    const invoke: Invoke = (channel, request) => {
      calls.push([channel, request]);
      const value =
        channel === 'console.list'
          ? { views: [view('a')], dropped: 2 }
          : channel === 'console.raw'
            ? { view: view('a', entry, false) }
            : {};
      return Promise.resolve({ ok: true, value });
    };
    const api = createConsoleApi(invoke);
    expect((await api.list()).dropped).toBe(2);
    expect((await api.raw('a'))?.masked).toBe(false);
    await api.clear();
    expect(calls.map(([channel]) => channel)).toEqual(['console.list', 'console.raw', 'console.clear']);
  });
});

describe('console drawer', () => {
  const open = async (api: ConsoleApi, onClose = vi.fn()): Promise<void> => {
    render(<ConsoleDrawer api={api} refreshKey={0} onClose={onClose} />);
    await screen.findByText(/GET https:\/\/api\.test\/a/);
  };

  it('Given requests, when the drawer opens, then each is listed with time, level, method, address, status and duration', async () => {
    await open(fakeApi([view('a'), view('b', { statusCode: 500, statusMessage: 'Server Error', level: 'error' })]));
    const first = screen.getAllByRole('group')[0];
    expect(first?.textContent).toContain('10:00:01.234');
    expect(first?.textContent).toContain('INFO');
    expect(first?.textContent).toContain('200 OK');
    expect(first?.textContent).toContain('12 ms');
  });

  it('Given a request that failed with no timing, when listed, then the line has no duration', async () => {
    await open(fakeApi([view('a', { outcome: 'failed', level: 'error', statusCode: undefined, totalMs: undefined })]));
    const line = screen.getAllByRole('group')[0]?.querySelector('summary')?.textContent ?? '';
    expect(line).toContain('failed');
    expect(line).not.toContain(' ms');
  });

  it('Given an entry, when it is expanded, then it shows network details, headers, bodies and the raw request', async () => {
    await open(fakeApi([view('a')]));
    for (const name of [
      'Network details',
      'Request headers',
      'Request body',
      'Response headers',
      'Response body',
      'Raw request',
    ]) {
      expect(screen.getByRole('region', { name, hidden: true })).toBeTruthy();
    }
    expect(screen.getByText('Remote address: 10.0.0.1:443')).toBeTruthy();
    expect(screen.getByText('HTTP version: 1.1')).toBeTruthy();
    expect(screen.getByText('Client certificate: api.test:8443')).toBeTruthy();
  });

  it('Given an entry without details, headers or bodies, when expanded, then it says so', async () => {
    await open(
      fakeApi([
        view('a', {
          network: {},
          requestHeaders: [],
          responseHeaders: [],
          responseBody: undefined,
          errorMessage: 'boom',
        }),
      ]),
    );
    expect(screen.getByText('No network details')).toBeTruthy();
    expect(screen.getAllByText('None')).toHaveLength(2);
    expect(screen.getAllByText('Empty').length).toBeGreaterThan(0);
    expect(screen.getByText('boom')).toBeTruthy();
  });

  it('Given secrets in the entry, when listed, then they are masked, and Show raw values warns first and reveals them after it', async () => {
    const api = fakeApi([view('a')]);
    await open(api);
    expect(screen.queryByText(/real-secret/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show raw values' }));
    expect(screen.getByRole('dialog', { name: 'Show raw values?' })).toBeTruthy();
    expect(api.rawAsked).toEqual([]);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show raw values' }));
    await waitFor(() => {
      expect(screen.getAllByText(/real-secret/).length).toBeGreaterThan(0);
    });
    expect(screen.getByRole('button', { name: 'Hide raw values' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Hide raw values' }));
    await waitFor(() => {
      expect(screen.queryByText(/real-secret/)).toBeNull();
    });
  });

  it('Given the raw values warning, when Cancel or Escape is chosen, then nothing is revealed', async () => {
    const api = fakeApi([view('a')]);
    await open(api);
    fireEvent.click(screen.getByRole('button', { name: 'Show raw values' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show raw values' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.rawAsked).toEqual([]);
  });

  it('Given an entry that vanished while raw values are shown, when they are asked for, then the masked one stays', async () => {
    const api = fakeApi([view('a')]);
    api.raw = (id: string): Promise<ConsoleView | undefined> => {
      api.rawAsked.push(id);
      return Promise.resolve(undefined);
    };
    await open(api);
    fireEvent.click(screen.getByRole('button', { name: 'Show raw values' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Show raw values' }));
    await waitFor(() => {
      expect(api.rawAsked).toEqual(['a']);
    });
    expect(screen.queryByText(/real-secret/)).toBeNull();
  });

  it('Given the filters, when level, type, search and hide network are used, then the list follows', async () => {
    await open(fakeApi([view('a'), view('b', { level: 'warn', statusCode: 404, statusMessage: 'Not Found' })]));
    fireEvent.change(screen.getByLabelText(/Level/), { target: { value: 'warn' } });
    expect(screen.queryByText(/GET https:\/\/api\.test\/a/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Level/), { target: { value: 'all' } });
    fireEvent.change(screen.getByLabelText(/Type/), { target: { value: 'network' } });
    fireEvent.change(screen.getByLabelText('Search the console'), { target: { value: '/b' } });
    expect(screen.queryByText(/GET https:\/\/api\.test\/a/)).toBeNull();
    expect(screen.getByText(/GET https:\/\/api\.test\/b/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Hide network'));
    expect(screen.getByText('No requests yet.')).toBeTruthy();
  });

  it('Given the timestamps switch, when it is turned off, then the time disappears from the list', async () => {
    await open(fakeApi([view('a')]));
    fireEvent.click(screen.getByLabelText('Timestamps'));
    expect(screen.getAllByRole('group')[0]?.textContent).not.toContain('10:00:01.234');
  });

  it('Given entries, when Copy is chosen, then the text of the shown entries goes to the clipboard', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.assign(navigator, { clipboard: { writeText } });
    await open(fakeApi([view('a'), view('b')]));
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledOnce();
    const copied = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(copied).toContain('https://api.test/a');
    expect(copied).toContain('https://api.test/b');
  });

  it('Given entries, when Clear is chosen, then they are removed from the list and from the main process', async () => {
    const api = fakeApi([view('a')]);
    await open(api);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await screen.findByText('No requests yet.');
    expect(api.cleared).toBe(1);
  });

  it('Given dropped entries, when listed, then the count is shown; Close calls back', async () => {
    const onClose = vi.fn();
    await open(fakeApi([view('a')], 7), onClose);
    expect(screen.getByRole('status').textContent).toBe('7 older entries were dropped.');
    fireEvent.click(screen.getByRole('button', { name: 'Close the console' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('Given the open drawer, when time passes or a request finishes, then the list is fetched again', async () => {
    vi.useFakeTimers();
    const api = fakeApi([view('a')]);
    const { rerender } = render(<ConsoleDrawer api={api} refreshKey={0} onClose={() => undefined} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    const after = api.listings;
    expect(after).toBeGreaterThanOrEqual(3);
    rerender(<ConsoleDrawer api={api} refreshKey={1} onClose={() => undefined} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(api.listings).toBeGreaterThan(after);
  });
});
