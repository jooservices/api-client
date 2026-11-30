// @vitest-environment jsdom
import type { Invoke } from '@api-client/ipc';
import { NO_BODY } from '@api-client/requests';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExecutionResultMessage, SendInputMessage } from '../../../shared/execution-channels.js';
import { unavailableExecution } from '../../shell/use-executions.js';
import { MainWindow } from '../../shell/main-window.js';
import {
  createHistoryApi,
  type Comparison,
  type HistoryApi,
  type HistoryEntryView,
  type OpenedHistory,
} from './api.js';
import { EMPTY_FILTER, isFiltering, toFilter } from './filter-form.js';
import { HistoryPanel } from './history-panel.js';
import { statusText, toRows } from './history-rows.js';
import { setField, fieldValue } from '../../test-support/fields.js';

afterEach(cleanup);

const NOW = new Date();
const iso = (daysAgo: number, hour = 10): string => {
  const date = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - daysAgo, hour, 30);
  return date.toISOString();
};

const entry = (id: string, overrides: Partial<HistoryEntryView> = {}): HistoryEntryView => ({
  id,
  sentAt: iso(0),
  protocol: 'http',
  method: 'GET',
  url: `https://api.test/${id}`,
  outcome: 'completed',
  statusCode: 200,
  statusMessage: 'OK',
  totalMs: 20,
  ...overrides,
});

const sent = {
  method: 'POST',
  url: 'https://api.test/a?x=1',
  headers: [{ name: 'X-A', value: '1' }],
  body: NO_BODY,
  verifyTls: true,
};
const result: ExecutionResultMessage = {
  requestId: 'history-1',
  outcome: 'completed',
  response: {
    statusCode: 201,
    statusMessage: 'Created',
    httpVersion: '1.1',
    headers: [],
    sizeBytes: 3,
    totalMs: 9,
    bodyFile: '/tmp/h',
    timings: {},
  },
};
const opened: OpenedHistory = { found: true, request: sent, result, bodyStored: true };

const comparison: Comparison = {
  found: true,
  left: entry('a'),
  right: entry('b', { method: 'POST' }),
  request: [
    { field: 'Method', left: 'GET', right: 'POST', same: false },
    { field: 'URL', left: 'u', right: 'u', same: true },
  ],
  response: [{ field: 'Status', left: '200 OK', right: '201 Created', same: false }],
  body: [
    { kind: 'same', text: 'one' },
    { kind: 'removed', text: 'two' },
    { kind: 'added', text: 'three' },
  ],
};

interface Fake {
  readonly api: HistoryApi;
  readonly calls: string[];
  readonly lists: { workspaceId: string; filter: unknown; page: number }[];
}

function fake(pages: readonly (readonly HistoryEntryView[])[], overrides: Partial<HistoryApi> = {}): Fake {
  const calls: string[] = [];
  const lists: Fake['lists'] = [];
  return {
    calls,
    lists,
    api: {
      list: (workspaceId, filter, page) => {
        lists.push({ workspaceId, filter, page });
        return Promise.resolve(pages[page] ?? []);
      },
      open: () => Promise.resolve(opened),
      remove: (ids) => {
        calls.push(`remove:${ids.join(',')}`);
        return Promise.resolve(ids.length);
      },
      clear: (workspaceId) => {
        calls.push(`clear:${workspaceId}`);
        return Promise.resolve(2);
      },
      compare: () => Promise.resolve(comparison),
      comparePrevious: () => Promise.resolve({ found: false, reason: 'no-previous' }),
      settings: () => Promise.resolve({ saveResponses: true, maxEntries: 1000, maxAgeDays: 90 }),
      saveSettings: (settings) => Promise.resolve({ ok: true, settings }),
      ...overrides,
    },
  };
}

function panel(
  f: Fake,
  onOpen: (e: HistoryEntryView) => void = () => undefined,
  refreshKey = 0,
): ReturnType<typeof render> {
  return render(<HistoryPanel api={f.api} workspaceId="w1" refreshKey={refreshKey} onOpen={onOpen} />);
}

describe('filter form', () => {
  it('Given a filled form, when converted, then only the filled controls make the filter and dates cover whole local days', () => {
    expect(toFilter(EMPTY_FILTER)).toEqual({});
    expect(isFiltering(EMPTY_FILTER)).toBe(false);
    const filter = toFilter({
      text: 'x',
      method: 'GET',
      statusClass: '4xx',
      protocol: 'http',
      from: '2026-11-01',
      to: '2026-11-02',
    });
    expect(filter).toMatchObject({ text: 'x', method: 'GET', statusClass: '4xx', protocol: 'http' });
    expect(new Date(String(filter.from)).getHours()).toBe(0);
    expect(new Date(String(filter.to)).getHours()).toBe(23);
    expect(toFilter({ ...EMPTY_FILTER, statusClass: 'nonsense' })).toEqual({});
    expect(isFiltering({ ...EMPTY_FILTER, text: 'a' })).toBe(true);
  });
});

describe('rows', () => {
  it('Given entries of two days, when turned into rows, then each day has a heading before its entries', () => {
    const rows = toRows([entry('a'), entry('b'), entry('c', { sentAt: iso(1) })], NOW);
    expect(rows.map((r) => (r.kind === 'day' ? r.label : r.entry.id))).toEqual(['Today', 'a', 'b', 'Yesterday', 'c']);
  });

  it('Given an entry with and without a status, when described, then the code or the way it ended is shown', () => {
    expect(statusText(entry('a'))).toBe('200');
    expect(statusText(entry('b', { outcome: 'failed', statusCode: undefined }))).toBe('Failed');
    expect(statusText(entry('c', { outcome: 'cancelled', statusCode: undefined }))).toBe('Cancelled');
  });
});

describe('history panel', () => {
  it('Given sent requests, when the panel opens, then entries are grouped by day with method, URL, status and time', async () => {
    const f = fake([[entry('a'), entry('b', { method: 'POST', statusCode: 404 }), entry('c', { sentAt: iso(1) })]]);
    panel(f);
    expect(await screen.findByLabelText('Today')).toBeTruthy();
    expect(screen.getByLabelText('Yesterday')).toBeTruthy();
    const list = screen.getByRole('list', { name: 'History entries' });
    expect(within(list).getByText('https://api.test/a')).toBeTruthy();
    expect(within(list).getByText('POST')).toBeTruthy();
    expect(within(list).getByText('404')).toBeTruthy();
    expect(f.lists[0]).toEqual({ workspaceId: 'w1', filter: {}, page: 0 });
  });

  it('Given no entries, when the panel opens, then it says nothing was sent; with a filter it says nothing matches', async () => {
    const f = fake([[]]);
    panel(f);
    expect(await screen.findByText('No requests sent yet.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Filter history'), { target: { value: 'zzz' } });
    expect(await screen.findByText('No request matches the filters.')).toBeTruthy();
  });

  it('Given an entry, when it is clicked, then it is handed to the window to open', async () => {
    const onOpen = vi.fn();
    const f = fake([[entry('a')]]);
    panel(f, onOpen);
    fireEvent.click(await screen.findByTitle('https://api.test/a'));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  });

  it('Given each filter control, when changed, then the list is asked again with that filter and Reset filters clears them', async () => {
    const f = fake([[entry('a')]]);
    panel(f);
    await screen.findByLabelText('Today');
    fireEvent.change(screen.getByLabelText('Filter history'), { target: { value: 'users' } });
    fireEvent.change(screen.getByLabelText('Method'), { target: { value: 'POST' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: '5xx' } });
    fireEvent.change(screen.getByLabelText('Protocol'), { target: { value: 'http' } });
    fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2026-11-30' } });
    await waitFor(() => {
      expect(f.lists.at(-1)?.filter).toMatchObject({
        text: 'users',
        method: 'POST',
        statusClass: '5xx',
        protocol: 'http',
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset filters' }));
    await waitFor(() => {
      expect(f.lists.at(-1)?.filter).toEqual({});
    });
    expect(screen.queryByRole('button', { name: 'Reset filters' })).toBeNull();
  });

  it('Given an entry, when its Delete action is used, then it is removed and the list reloads', async () => {
    const f = fake([[entry('a')]]);
    panel(f);
    fireEvent.click(await screen.findByRole('button', { name: 'Delete GET https://api.test/a' }));
    await waitFor(() => {
      expect(f.calls).toEqual(['remove:a']);
    });
    await waitFor(() => {
      expect(f.lists.length).toBeGreaterThan(1);
    });
  });

  it('Given the Save to collection action, when shown, then it is disabled until requests can be saved', async () => {
    panel(fake([[entry('a')]]));
    const button = await screen.findByRole('button', { name: 'Save GET https://api.test/a to a collection' });
    expect((button as HTMLButtonElement).disabled).toBe(true);
  });

  it('Given selected entries, when Delete selected is used, then exactly those are removed; Compare needs two', async () => {
    const f = fake([[entry('a'), entry('b'), entry('c')]]);
    panel(f);
    const select = async (id: string): Promise<void> => {
      fireEvent.click(await screen.findByLabelText(`Select GET https://api.test/${id}`));
    };
    const deleteSelected = screen.getByRole('button', { name: 'Delete selected' });
    const compare = screen.getByRole('button', { name: 'Compare' });
    expect((deleteSelected as HTMLButtonElement).disabled).toBe(true);
    await select('a');
    expect((compare as HTMLButtonElement).disabled).toBe(true);
    await select('b');
    expect((compare as HTMLButtonElement).disabled).toBe(false);
    await select('b');
    fireEvent.click(deleteSelected);
    await waitFor(() => {
      expect(f.calls).toEqual(['remove:a']);
    });
    await waitFor(() => {
      expect(f.lists.length).toBeGreaterThan(1);
    });
    expect(screen.getByLabelText<HTMLInputElement>('Select GET https://api.test/a').checked).toBe(true);
  });

  it('Given the filter form, when Enter submits it, then the page does not reload and the list stays', async () => {
    panel(fake([[entry('a')]]));
    await screen.findByLabelText('Today');
    const form = screen.getByRole('form', { name: 'History filters' });
    expect(fireEvent.submit(form)).toBe(false);
    expect(screen.getByLabelText('Today')).toBeTruthy();
  });

  it('Given two selected entries, when Compare is chosen, then the request, response and body differences are shown and can be closed', async () => {
    const f = fake([[entry('a'), entry('b')]]);
    panel(f);
    fireEvent.click(await screen.findByLabelText('Select GET https://api.test/a'));
    fireEvent.click(screen.getByLabelText('Select GET https://api.test/b'));
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    const dialog = await screen.findByRole('dialog', { name: 'Compare history entries' });
    expect(within(dialog).getByText('Method')).toBeTruthy();
    expect(within(dialog).getAllByText('Different').length).toBe(2);
    expect(within(dialog).getByLabelText('Body differences').textContent).toContain('- two');
    expect(within(dialog).getByLabelText('Body differences').textContent).toContain('+ three');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('Given two entries without comparable bodies, when compared, then the dialog says so; and an entry that vanished shows nothing', async () => {
    const f = fake([[entry('a'), entry('b')]], { compare: () => Promise.resolve({ ...comparison, body: undefined }) });
    panel(f);
    fireEvent.click(await screen.findByLabelText('Select GET https://api.test/a'));
    fireEvent.click(screen.getByLabelText('Select GET https://api.test/b'));
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    expect(await screen.findByText(/not both stored/)).toBeTruthy();
    cleanup();
    const gone = fake([[entry('a'), entry('b')]], { compare: () => Promise.resolve(undefined) });
    panel(gone);
    fireEvent.click(await screen.findByLabelText('Select GET https://api.test/a'));
    fireEvent.click(screen.getByLabelText('Select GET https://api.test/b'));
    fireEvent.click(screen.getByRole('button', { name: 'Compare' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('Given Clear all, when it is confirmed it clears the workspace, and Cancel or Escape keeps everything', async () => {
    const f = fake([[entry('a')]]);
    panel(f);
    await screen.findByLabelText('Today');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    fireEvent.keyDown(await screen.findByRole('dialog'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(f.calls).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Clear all' }));
    await waitFor(() => {
      expect(f.calls).toEqual(['clear:w1']);
    });
  });

  it('Given a full page, when Show more is used, then the next page is appended; a short page ends the list', async () => {
    const first = Array.from({ length: 100 }, (_, i) => entry(`a${String(i)}`));
    const f = fake([first, [entry('last')]]);
    panel(f);
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    await waitFor(() => {
      expect(f.lists.at(-1)?.page).toBe(1);
    });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    });
  });

  it('Given a request that finished, when the refresh key changes, then the list is loaded again', async () => {
    const f = fake([[entry('a')]]);
    const view = panel(f, () => undefined, 0);
    await screen.findByLabelText('Today');
    const before = f.lists.length;
    view.rerender(<HistoryPanel api={f.api} workspaceId="w1" refreshKey={1} onOpen={() => undefined} />);
    await waitFor(() => {
      expect(f.lists.length).toBeGreaterThan(before);
    });
  });

  it('Given the settings, when opened and saved, then the form closes; a refused value shows its message', async () => {
    const saves: unknown[] = [];
    const f = fake([[entry('a')]], {
      saveSettings: (settings) => {
        saves.push(settings);
        return Promise.resolve(
          settings.maxEntries === 0
            ? { ok: false as const, message: 'The history limits must be whole numbers.' }
            : { ok: true as const, settings },
        );
      },
    });
    panel(f);
    fireEvent.click(await screen.findByRole('button', { name: 'Settings' }));
    const form = await screen.findByRole('form', { name: 'History settings' });
    fireEvent.change(within(form).getByLabelText('Maximum entries'), { target: { value: '' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save settings' }));
    expect((await screen.findByRole('alert')).textContent).toContain('whole numbers');
    fireEvent.click(within(form).getByLabelText('Save responses in history'));
    fireEvent.change(within(form).getByLabelText('Maximum entries'), { target: { value: '50' } });
    fireEvent.change(within(form).getByLabelText('Maximum age in days'), { target: { value: '7' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save settings' }));
    await waitFor(() => {
      expect(screen.queryByRole('form', { name: 'History settings' })).toBeNull();
    });
    expect(saves.at(-1)).toEqual({ saveResponses: false, maxEntries: 50, maxAgeDays: 7 });
  });
});

describe('history api', () => {
  it('Given the main process answers, when each call is made, then the matching channel is used and not-found answers become undefined', async () => {
    const seen: string[] = [];
    const answers: Record<string, unknown> = {
      'history.list': { entries: [entry('a')] },
      'history.open': { found: false },
      'history.delete': { removed: 2 },
      'history.clear': { removed: 3 },
      'history.compare': { found: false },
      'history.comparePrevious': { found: false, reason: 'no-previous' },
      'history.settings': { saveResponses: true, maxEntries: 5, maxAgeDays: 6 },
      'history.saveSettings': { ok: false, message: 'no' },
    };
    const invoke: Invoke = (channel) => {
      seen.push(channel);
      return Promise.resolve({ ok: true, value: answers[channel] });
    };
    const api = createHistoryApi(invoke);
    expect(await api.list('w', {}, 0)).toHaveLength(1);
    expect(await api.open('a')).toBeUndefined();
    expect(await api.remove(['a', 'b'])).toBe(2);
    expect(await api.clear('w')).toBe(3);
    expect(await api.compare('a', 'b')).toBeUndefined();
    expect(await api.comparePrevious('w', { method: 'GET', url: 'u' }, true)).toEqual({
      found: false,
      reason: 'no-previous',
    });
    expect(await api.settings()).toMatchObject({ maxEntries: 5 });
    expect(await api.saveSettings({ saveResponses: true, maxEntries: 1, maxAgeDays: 1 })).toEqual({
      ok: false,
      message: 'no',
    });
    expect(seen).toEqual([
      'history.list',
      'history.open',
      'history.delete',
      'history.clear',
      'history.compare',
      'history.comparePrevious',
      'history.settings',
      'history.saveSettings',
    ]);
    const found: Invoke = (channel) =>
      Promise.resolve({
        ok: true,
        value: channel === 'history.open' ? opened : comparison,
      });
    const present = createHistoryApi(found);
    expect((await present.open('a'))?.request.method).toBe('POST');
    expect((await present.compare('a', 'b'))?.request).toHaveLength(2);
  });
});

describe('main window with history', () => {
  it('Given a history entry, when it is opened from the sidebar, then a new tab shows the request as sent and its stored response', async () => {
    const f = fake([[entry('a', { method: 'POST', url: 'https://api.test/a?x=1' })]]);
    render(<MainWindow banner={null} history={f.api} />);
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    fireEvent.click(await screen.findByTitle('https://api.test/a?x=1'));
    await waitFor(() => {
      expect(screen.getAllByRole('tab', { name: /Untitled Request|POST/ }).length).toBeGreaterThan(1);
    });
    expect((await screen.findAllByText(/201 Created/)).length).toBeGreaterThan(0);
    expect(fieldValue(screen.getByLabelText('Request URL'))).toBe('https://api.test/a?x=1');
  });

  it('Given an entry that no longer exists, when it is clicked, then nothing opens', async () => {
    const f = fake([[entry('a')]], { open: () => Promise.resolve(undefined) });
    render(<MainWindow banner={null} history={f.api} />);
    const tabs = screen.getAllByRole('tab').length;
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    fireEvent.click(await screen.findByTitle('https://api.test/a'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getAllByRole('tab').length).toBe(tabs);
  });

  it('Given a selected workspace, when a request is sent, then the message names it and the history list is refreshed', async () => {
    const sentMessages: { workspaceId?: string | undefined }[] = [];
    const execution = {
      ...unavailableExecution,
      send: (input: SendInputMessage) => {
        sentMessages.push(input);
        return Promise.resolve({ requestId: input.requestId, outcome: 'cancelled' as const });
      },
    };
    const f = fake([[]]);
    render(<MainWindow banner={null} execution={execution} history={f.api} workspaceId="w9" />);
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    await screen.findByText('No requests sent yet.');
    const before = f.lists.length;
    setField(screen.getByRole('textbox', { name: 'Request URL' }), 'https://x.test');
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => {
      expect(sentMessages[0]?.workspaceId).toBe('w9');
    });
    await waitFor(() => {
      expect(f.lists.length).toBeGreaterThan(before);
    });
    expect(f.lists.at(-1)?.workspaceId).toBe('w9');
  });

  it('Given no history, when the History tab is chosen, then the sidebar says there is nothing yet', () => {
    render(<MainWindow banner={null} />);
    fireEvent.click(screen.getByRole('tab', { name: 'History' }));
    expect(screen.getByText('Nothing here yet.')).toBeTruthy();
  });
});
